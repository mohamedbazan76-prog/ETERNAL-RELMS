import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, beforeEach, describe, it } from 'node:test';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'er-commercial-store-test-'));
process.env.ER_DATA_DIR = tmpDir;

const {
  addPaymentOrder,
  computePaymobHmacHex,
  hasInstaPayReference,
  hasProcessedWebhookTx,
  markProcessedWebhookTx,
  resetCommercialStateForTests,
  verifyPaymobHmac,
} = await import('./commercialStore.ts');

describe('Commercial Store & Paymob HMAC Verification', () => {
  beforeEach(() => {
    resetCommercialStateForTests();
  });

  after(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('verifies valid Paymob HMAC-SHA512 signatures and rejects tampered/missing ones', () => {
    const secret = 'test_hmac_secret_12345';
    const sampleObj = {
      id: 777123,
      amount_cents: 14900,
      currency: 'EGP',
      created_at: '2026-12-25T12:00:00Z',
      error_occured: false,
      has_parent_transaction: false,
      integration_id: 99,
      is_3d_secure: true,
      is_auth: false,
      is_capture: false,
      is_refunded: false,
      is_standalone_payment: true,
      is_voided: false,
      order: { id: 444555 },
      owner: 11,
      pending: false,
      source_data: { pan: '1234', sub_type: 'InstaPay', type: 'wallet' },
      success: true,
    };

    const validSig = computePaymobHmacHex(sampleObj, secret);
    assert.equal(verifyPaymobHmac(sampleObj, validSig, secret), true);

    // Tampered amount must fail HMAC verification
    assert.equal(verifyPaymobHmac({ ...sampleObj, amount_cents: 100 }, validSig, secret), false);
    // Wrong secret must fail
    assert.equal(verifyPaymobHmac(sampleObj, validSig, 'wrong_secret'), false);
    // Missing signature must fail
    assert.equal(verifyPaymobHmac(sampleObj, undefined, secret), false);
    assert.equal(verifyPaymobHmac(sampleObj, '', secret), false);
  });

  it('enforces webhook idempotency and duplicate InstaPay reference prevention', () => {
    assert.equal(hasProcessedWebhookTx('tx_abc'), false);
    markProcessedWebhookTx('tx_abc');
    assert.equal(hasProcessedWebhookTx('tx_abc'), true);

    assert.equal(hasInstaPayReference('IPN-999111'), false);
    addPaymentOrder({
      id: 'ord_test_1',
      accountId: 'acc_1',
      accountEmail: 'player@example.com',
      characterName: 'Hero',
      provider: 'manual_instapay',
      productId: 'premium_30d',
      productName: 'Eternal Realms Premium (30 Days)',
      daysGranted: 30,
      amountEgp: 149,
      currency: 'EGP',
      status: 'pending',
      referenceNumber: 'IPN-999111',
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    });
    assert.equal(hasInstaPayReference('IPN-999111'), true);
    assert.equal(hasInstaPayReference('IPN-000000'), false);
  });
});
