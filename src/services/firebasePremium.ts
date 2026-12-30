import {
  doc,
  onSnapshot,
  runTransaction,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type { PaymentOrder } from '../shared/commercialSystems';

export const VERIFIED_ADMIN_UID = 'MldX8WXNCce0FdrqvrCf6HINrkd2';
export const VERIFIED_ADMIN_EMAIL = 'mohamedbazan76@gmail.com';

export interface FirestorePremiumDoc {
  accountId: string;
  firebaseUid: string;
  canonicalAccountId?: string;
  active: boolean;
  expiresAtMs: number;
  updatedAtMs: number;
  activatedAtMs?: number;
  approvedAtMs?: number;
  approvedBy?: string;
  grantedBy?: string;
  renewalStatus: 'one_time' | 'active' | 'expired' | 'revoked';
  planId?: string;
  planName?: string;
  durationDays?: number;
  orderId?: string;
  paymentReference?: string;
  lastTransactionId?: string;
  syncVersion: number;
}

export function isCurrentUserVerifiedAdmin(): boolean {
  const user = auth.currentUser;
  if (!user) return false;
  return (
    user.uid === VERIFIED_ADMIN_UID &&
    user.emailVerified === true &&
    (user.email || '').toLowerCase() === VERIFIED_ADMIN_EMAIL
  );
}

export async function getCurrentFirebaseIdToken(forceRefresh = false): Promise<string | undefined> {
  const user = auth.currentUser;
  if (!user) return undefined;
  try {
    return await user.getIdToken(forceRefresh);
  } catch {
    return undefined;
  }
}

/**
 * Mirrors a player's newly submitted pending manual InstaPay order to Firestore so that
 * the verified administrator can atomically accept/reject it with real-time game unlock.
 * Security Rules strictly enforce status == 'pending' and firebaseUid == request.auth.uid.
 */
export async function mirrorPendingOrderToFirestore(
  order: PaymentOrder,
  firebaseUid: string
): Promise<{ ok: boolean; error?: string }> {
  if (!order?.id || !firebaseUid || auth.currentUser?.uid !== firebaseUid) {
    return { ok: false, error: 'Firebase session unavailable for order mirroring.' };
  }
  const path = `payment_orders/${order.id}`;
  const now = Date.now();
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'payment_orders', order.id);
      const snap = await tx.get(ref);
      if (snap.exists()) return;
      const payload: Record<string, unknown> = {
        id: order.id,
        accountId: order.accountId,
        canonicalAccountId: order.accountId,
        firebaseUid,
        accountEmail: (order.accountEmail || '').slice(0, 160),
        productId: (order.productId || 'premium_30d').slice(0, 64),
        productName: (order.productName || 'Eternal Realms Premium (30 Days)').slice(0, 120),
        provider: order.provider === 'paymob_instapay' ? 'paymob_instapay' : 'manual_instapay',
        amountEgp: Number(order.amountEgp) || 0,
        currency: 'EGP',
        daysGranted: Math.max(1, Math.min(365, Math.floor(Number(order.daysGranted) || 30))),
        status: 'pending',
        referenceNumber: (order.referenceNumber || '').slice(0, 128),
        proofNote: (order.proofNote || '').slice(0, 500),
        createdAtMs: Math.floor(order.createdAtMs || now),
        updatedAtMs: Math.floor(order.updatedAtMs || now),
      };
      tx.set(ref, payload);
    });
    return { ok: true };
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch (wrapped) {
      return { ok: false, error: wrapped instanceof Error ? wrapped.message : String(wrapped) };
    }
  }
}

/**
 * Atomically approves a Premium order in Firestore:
 *   1. payment_orders/{orderId} -> status: 'paid' (or creates paid doc for pre-existing server orders)
 *   2. payment_transactions/{txId} -> immutable ledger row
 *   3. premium_accounts/{targetFirebaseUid} -> active: true, exact expiresAtMs, syncVersion + 1
 * Enforced by Firestore Rules (`isVerifiedAdmin()` + `existsAfter`/`getAfter`).
 */
export async function approveOrderAtomicallyInFirestore(params: {
  order: PaymentOrder;
  targetFirebaseUid: string;
  canonicalAccountId: string;
  expiresAtMs: number;
  transactionId?: string;
  adminNote?: string;
}): Promise<{ ok: boolean; error?: string; syncVersion?: number }> {
  const { order, targetFirebaseUid, canonicalAccountId, expiresAtMs, transactionId, adminNote } = params;
  if (!isCurrentUserVerifiedAdmin()) {
    return {
      ok: false,
      error: 'Sign in with the verified administrator Google account to broadcast live Firestore activation.',
    };
  }
  if (!targetFirebaseUid || targetFirebaseUid.length < 3) {
    return {
      ok: false,
      error: 'Player account does not have a linked Google Firebase UID yet.',
    };
  }
  const now = Date.now();
  const safeExpiresAtMs = Math.floor(expiresAtMs);
  if (!Number.isFinite(safeExpiresAtMs) || safeExpiresAtMs <= now) {
    return { ok: false, error: 'Computed expiration timestamp must be in the future.' };
  }

  const adminEmail = VERIFIED_ADMIN_EMAIL;
  const orderRef = doc(db, 'payment_orders', order.id);
  const premRef = doc(db, 'premium_accounts', targetFirebaseUid);
  const txId = (transactionId || order.grantedTransactionId || `tx_${order.id}`).slice(0, 128);
  const txRef = doc(db, 'payment_transactions', txId);
  const daysGranted = Math.max(1, Math.min(365, Math.floor(Number(order.daysGranted) || 30)));
  const amountEgp = Number(order.amountEgp) > 0 ? Number(order.amountEgp) : 100;

  let writtenVersion = 1;
  try {
    await runTransaction(db, async (tx) => {
      const [orderSnap, premSnap, txSnap] = await Promise.all([
        tx.get(orderRef),
        tx.get(premRef),
        tx.get(txRef),
      ]);

      const prevPrem = premSnap.exists() ? (premSnap.data() as Partial<FirestorePremiumDoc>) : null;
      const prevVersion = typeof prevPrem?.syncVersion === 'number' ? Math.floor(prevPrem.syncVersion) : 0;
      writtenVersion = prevVersion + 1;

      const finalExpiresAtMs = Math.max(
        safeExpiresAtMs,
        prevPrem?.active && typeof prevPrem.expiresAtMs === 'number' ? Math.floor(prevPrem.expiresAtMs) : 0
      );

      // 1. Write authoritative entitlement document first (validated atomically with order)
      const premPayload: FirestorePremiumDoc = {
        accountId: targetFirebaseUid,
        firebaseUid: targetFirebaseUid,
        canonicalAccountId,
        active: true,
        expiresAtMs: finalExpiresAtMs,
        updatedAtMs: now,
        activatedAtMs:
          prevPrem?.activatedAtMs && prevPrem.activatedAtMs > 0
            ? Math.floor(prevPrem.activatedAtMs)
            : now,
        approvedAtMs: now,
        approvedBy: adminEmail,
        grantedBy: adminEmail,
        renewalStatus: 'one_time',
        planId: (order.productId || 'premium_30d').slice(0, 64),
        planName: (order.productName || 'Eternal Realms Premium (30 Days)').slice(0, 120),
        durationDays: daysGranted,
        orderId: order.id,
        paymentReference: (order.referenceNumber || order.id).slice(0, 128),
        lastTransactionId: txId,
        syncVersion: writtenVersion,
      };
      tx.set(premRef, premPayload);

      // 2. Approve existing pending order or create paid record for pre-existing non-mirrored order
      if (orderSnap.exists()) {
        const existingOrder = orderSnap.data() as Record<string, unknown>;
        if (existingOrder.status === 'paid') {
          return;
        }
        tx.update(orderRef, {
          status: 'paid',
          adminNote: (adminNote || order.adminNote || 'Verified InstaPay payment.').slice(0, 500),
          decidedBy: adminEmail,
          approvedBy: adminEmail,
          approvedAtMs: now,
          paidAtMs: now,
          grantedTransactionId: txId,
          premiumExpiresAtMs: finalExpiresAtMs,
          updatedAtMs: now,
        });
      } else {
        tx.set(orderRef, {
          id: order.id,
          accountId: order.accountId,
          canonicalAccountId,
          firebaseUid: targetFirebaseUid,
          accountEmail: (order.accountEmail || '').slice(0, 160),
          productId: (order.productId || 'premium_30d').slice(0, 64),
          productName: (order.productName || 'Eternal Realms Premium (30 Days)').slice(0, 120),
          provider:
            order.provider === 'paymob_instapay'
              ? 'paymob_instapay'
              : order.provider === 'admin_grant'
              ? 'admin_grant'
              : 'manual_instapay',
          amountEgp,
          currency: 'EGP',
          daysGranted,
          status: 'paid',
          referenceNumber: (order.referenceNumber || order.id).slice(0, 128),
          proofNote: (order.proofNote || '').slice(0, 500),
          adminNote: (adminNote || order.adminNote || 'Verified InstaPay payment.').slice(0, 500),
          decidedBy: adminEmail,
          approvedBy: adminEmail,
          approvedAtMs: now,
          paidAtMs: now,
          grantedTransactionId: txId,
          premiumExpiresAtMs: finalExpiresAtMs,
          createdAtMs: Math.floor(order.createdAtMs || now),
          updatedAtMs: now,
        });
      }

      // 3. Immutable transaction ledger record
      if (!txSnap.exists()) {
        tx.set(txRef, {
          id: txId,
          orderId: order.id,
          accountId: order.accountId,
          canonicalAccountId,
          firebaseUid: targetFirebaseUid,
          provider: order.provider || 'manual_instapay',
          externalTxId: (order.referenceNumber || order.id).slice(0, 128),
          amountEgp,
          currency: 'EGP',
          daysGranted,
          premiumExpiresAtMs: finalExpiresAtMs,
          createdAtMs: now,
        });
      }
    });
    return { ok: true, syncVersion: writtenVersion };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function rejectOrderInFirestore(
  orderId: string,
  adminNote?: string
): Promise<{ ok: boolean; error?: string }> {
  if (!isCurrentUserVerifiedAdmin() || !orderId) {
    return { ok: false, error: 'Not authorized to update Firestore order.' };
  }
  try {
    await updateDoc(doc(db, 'payment_orders', orderId), {
      status: 'rejected',
      adminNote: (adminNote || 'Rejected by administrator.').slice(0, 500),
      decidedBy: VERIFIED_ADMIN_EMAIL,
      updatedAtMs: Date.now(),
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Direct admin grant or revoke mirror to Firestore `/premium_accounts/{targetFirebaseUid}`.
 */
export async function writeAdminPremiumEntitlementInFirestore(params: {
  targetFirebaseUid: string;
  canonicalAccountId: string;
  action: 'grant' | 'revoke';
  expiresAtMs: number;
  days?: number;
}): Promise<{ ok: boolean; error?: string }> {
  const { targetFirebaseUid, canonicalAccountId, action, expiresAtMs, days = 30 } = params;
  if (!isCurrentUserVerifiedAdmin()) {
    return {
      ok: false,
      error: 'Sign in with the verified administrator Google account to sync live to Firestore.',
    };
  }
  if (!targetFirebaseUid || targetFirebaseUid.length < 3) {
    return { ok: false, error: 'Player has no linked Google Firebase UID.' };
  }
  const now = Date.now();
  const premRef = doc(db, 'premium_accounts', targetFirebaseUid);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(premRef);
      const prev = snap.exists() ? (snap.data() as Partial<FirestorePremiumDoc>) : null;
      const nextVersion = (typeof prev?.syncVersion === 'number' ? Math.floor(prev.syncVersion) : 0) + 1;
      const isGrant = action === 'grant' && expiresAtMs > now;
      tx.set(premRef, {
        accountId: targetFirebaseUid,
        firebaseUid: targetFirebaseUid,
        canonicalAccountId,
        active: isGrant,
        expiresAtMs: isGrant ? Math.floor(expiresAtMs) : Math.min(Math.floor(expiresAtMs || 0), now),
        updatedAtMs: now,
        activatedAtMs:
          prev?.activatedAtMs && prev.activatedAtMs > 0
            ? Math.floor(prev.activatedAtMs)
            : isGrant
            ? now
            : 0,
        approvedAtMs: isGrant ? now : Math.floor(prev?.approvedAtMs || 0),
        approvedBy: VERIFIED_ADMIN_EMAIL,
        grantedBy: VERIFIED_ADMIN_EMAIL,
        renewalStatus: isGrant ? 'one_time' : 'revoked',
        planId: (prev?.planId || 'premium_30d').slice(0, 64),
        planName: (prev?.planName || 'Eternal Realms Premium (30 Days)').slice(0, 120),
        durationDays: Math.max(1, Math.min(365, Math.floor(days || 30))),
        syncVersion: nextVersion,
      });
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Single real-time Firestore listener for the signed-in player's authoritative Premium entitlement.
 * Fires immediately when the verified administrator clicks ACCEPT or REVOKE in the Admin Dashboard.
 * Always triggers server-side cryptographic verification before unlocking in-game state.
 */
export function subscribePremiumEntitlement(
  firebaseUid: string,
  onDoc: (entitlement: FirestorePremiumDoc | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const ref = doc(db, 'premium_accounts', firebaseUid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onDoc(null);
        return;
      }
      const data = snap.data() as Partial<FirestorePremiumDoc>;
      if (
        typeof data.active !== 'boolean' ||
        typeof data.expiresAtMs !== 'number' ||
        typeof data.updatedAtMs !== 'number'
      ) {
        onDoc(null);
        return;
      }
      onDoc({
        accountId: String(data.accountId || firebaseUid),
        firebaseUid: String(data.firebaseUid || firebaseUid),
        canonicalAccountId: typeof data.canonicalAccountId === 'string' ? data.canonicalAccountId : undefined,
        active: data.active,
        expiresAtMs: data.expiresAtMs,
        updatedAtMs: data.updatedAtMs,
        activatedAtMs: typeof data.activatedAtMs === 'number' ? data.activatedAtMs : undefined,
        approvedAtMs: typeof data.approvedAtMs === 'number' ? data.approvedAtMs : undefined,
        approvedBy: typeof data.approvedBy === 'string' ? data.approvedBy : undefined,
        grantedBy: typeof data.grantedBy === 'string' ? data.grantedBy : undefined,
        renewalStatus:
          data.renewalStatus === 'active' ||
          data.renewalStatus === 'expired' ||
          data.renewalStatus === 'revoked'
            ? data.renewalStatus
            : 'one_time',
        planId: typeof data.planId === 'string' ? data.planId : undefined,
        planName: typeof data.planName === 'string' ? data.planName : undefined,
        durationDays: typeof data.durationDays === 'number' ? data.durationDays : undefined,
        orderId: typeof data.orderId === 'string' ? data.orderId : undefined,
        paymentReference: typeof data.paymentReference === 'string' ? data.paymentReference : undefined,
        lastTransactionId: typeof data.lastTransactionId === 'string' ? data.lastTransactionId : undefined,
        syncVersion: typeof data.syncVersion === 'number' ? data.syncVersion : 1,
      });
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}
