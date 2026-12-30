import fs from 'node:fs';
import path from 'node:path';
import {
  computeManifestTotalSha256,
  parseJsonStrict,
  safeWriteJsonAtomic,
  sha256Buffer,
} from './safePersistence.ts';
import type { BackupManifest } from './portalStore.ts';

export interface RestoreConflictItem {
  category: 'account' | 'character' | 'order' | 'transaction' | 'premium' | 'commercial' | 'snapshot_time';
  id: string;
  reason: string;
  resolution: 'preserved_newer_target' | 'restored_from_backup' | 'merged';
}

export interface ConflictDetectionReport {
  hasConflicts: boolean;
  conflicts: RestoreConflictItem[];
  sourceCounts: {
    accounts: number;
    sessions: number;
    orders: number;
    transactions: number;
    premiumAccounts: number;
  };
  targetCounts: {
    accounts: number;
    sessions: number;
    orders: number;
    transactions: number;
    premiumAccounts: number;
  };
}

export interface SafeRecoveryResult {
  ok: boolean;
  verified: boolean;
  error?: string;
  rollbackDir?: string;
  restoredFiles: string[];
  conflictReport?: ConflictDetectionReport;
}

const DATA_FILENAMES = [
  'portal-state.json',
  'world-state.json',
  'commercial_state.json',
  'expansion_state.json',
  'audit-log.jsonl',
] as const;

export function verifySnapshotDirectoryIntegrity(snapshotDir: string): {
  ok: boolean;
  reason?: string;
  manifest?: BackupManifest;
} {
  try {
    const resolvedDir = path.resolve(snapshotDir);
    const manifestPath = path.join(resolvedDir, 'manifest.json');
    if (!fs.existsSync(manifestPath)) {
      return { ok: false, reason: 'missing_manifest' };
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as BackupManifest;
    if (!manifest || manifest.version !== 1 || !Array.isArray(manifest.files) || manifest.files.length === 0) {
      return { ok: false, reason: 'invalid_manifest' };
    }
    for (const file of manifest.files) {
      const safeName = path.basename(file.name);
      const resolvedFile = path.resolve(resolvedDir, safeName);
      if (!resolvedFile.startsWith(resolvedDir + path.sep) || !fs.existsSync(resolvedFile)) {
        return { ok: false, reason: `missing_file:${safeName}` };
      }
      const buf = fs.readFileSync(resolvedFile);
      if (buf.length !== file.bytes || sha256Buffer(buf) !== file.sha256) {
        return { ok: false, reason: `checksum_mismatch:${safeName}` };
      }
      if (safeName.endsWith('.json')) {
        if (!parseJsonStrict(buf.toString('utf8'))) {
          return { ok: false, reason: `invalid_json:${safeName}` };
        }
      } else if (safeName.endsWith('.jsonl')) {
        const lines = buf.toString('utf8').split(/\r?\n/).filter((l) => l.trim().length > 0);
        for (const line of lines) {
          JSON.parse(line);
        }
      }
    }
    if (manifest.totalSha256) {
      const computedTotal = computeManifestTotalSha256(manifest.files);
      if (computedTotal !== manifest.totalSha256) {
        return { ok: false, reason: 'manifest_total_checksum_mismatch' };
      }
    }
    return { ok: true, manifest };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : 'verify_error' };
  }
}

function readJsonIfValid(filePath: string): Record<string, any> | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    return parseJsonStrict<Record<string, any>>(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

export function detectRestoreConflicts(params: {
  snapshotDir: string;
  targetDataDir: string;
}): ConflictDetectionReport {
  const srcPortal = readJsonIfValid(path.join(params.snapshotDir, 'portal-state.json')) || {};
  const dstPortal = readJsonIfValid(path.join(params.targetDataDir, 'portal-state.json')) || {};
  const srcWorld = readJsonIfValid(path.join(params.snapshotDir, 'world-state.json')) || {};
  const dstWorld = readJsonIfValid(path.join(params.targetDataDir, 'world-state.json')) || {};
  const srcComm = readJsonIfValid(path.join(params.snapshotDir, 'commercial_state.json')) || {};
  const dstComm = readJsonIfValid(path.join(params.targetDataDir, 'commercial_state.json')) || {};
  const srcExp = readJsonIfValid(path.join(params.snapshotDir, 'expansion_state.json')) || {};
  const dstExp = readJsonIfValid(path.join(params.targetDataDir, 'expansion_state.json')) || {};

  const conflicts: RestoreConflictItem[] = [];

  if (typeof dstPortal.savedAt === 'number' && typeof srcPortal.savedAt === 'number' && dstPortal.savedAt > srcPortal.savedAt) {
    conflicts.push({
      category: 'snapshot_time',
      id: 'portal-state.json',
      reason: `Target portal-state savedAt (${dstPortal.savedAt}) is newer than backup (${srcPortal.savedAt})`,
      resolution: 'preserved_newer_target',
    });
  }
  if (typeof dstWorld.savedAt === 'number' && typeof srcWorld.savedAt === 'number' && dstWorld.savedAt > srcWorld.savedAt) {
    conflicts.push({
      category: 'snapshot_time',
      id: 'world-state.json',
      reason: `Target world-state savedAt (${dstWorld.savedAt}) is newer than backup (${srcWorld.savedAt})`,
      resolution: 'preserved_newer_target',
    });
  }

  const srcAccounts = (srcPortal.accounts && typeof srcPortal.accounts === 'object' ? srcPortal.accounts : {}) as Record<string, any>;
  const dstAccounts = (dstPortal.accounts && typeof dstPortal.accounts === 'object' ? dstPortal.accounts : {}) as Record<string, any>;
  for (const [accId, dstAcc] of Object.entries(dstAccounts)) {
    const srcAcc = srcAccounts[accId];
    if (!srcAcc) {
      conflicts.push({
        category: 'account',
        id: accId,
        reason: 'Account exists in target but is absent from backup snapshot',
        resolution: 'preserved_newer_target',
      });
    } else if ((dstAcc?.lastLoginAt || 0) > (srcAcc?.lastLoginAt || 0)) {
      conflicts.push({
        category: 'account',
        id: accId,
        reason: 'Target account has newer login/character updates than backup',
        resolution: 'merged',
      });
    }
  }

  const srcSessions = (srcWorld.sessions && typeof srcWorld.sessions === 'object' ? srcWorld.sessions : {}) as Record<string, any>;
  const dstSessions = (dstWorld.sessions && typeof dstWorld.sessions === 'object' ? dstWorld.sessions : {}) as Record<string, any>;
  for (const [charId, dstChar] of Object.entries(dstSessions)) {
    const srcChar = srcSessions[charId];
    if (!srcChar) {
      conflicts.push({
        category: 'character',
        id: charId,
        reason: 'Character exists in target but is absent from backup snapshot',
        resolution: 'preserved_newer_target',
      });
    } else {
      const dstSeq = Number(dstChar?.saveSeq || 0);
      const srcSeq = Number(srcChar?.saveSeq || 0);
      const dstXp = Number(dstChar?.xp || 0);
      const srcXp = Number(srcChar?.xp || 0);
      const dstLvl = Number(dstChar?.level || 1);
      const srcLvl = Number(srcChar?.level || 1);
      if (dstSeq > srcSeq || dstLvl > srcLvl || dstXp > srcXp) {
        conflicts.push({
          category: 'character',
          id: charId,
          reason: `Target character is newer (target lv=${dstLvl}/xp=${dstXp}/seq=${dstSeq} vs backup lv=${srcLvl}/xp=${srcXp}/seq=${srcSeq})`,
          resolution: 'preserved_newer_target',
        });
      }
    }
  }

  const srcOrders = Array.isArray(srcComm.orders) ? srcComm.orders : [];
  const dstOrders = Array.isArray(dstComm.orders) ? dstComm.orders : [];
  const srcOrderIds = new Set(srcOrders.map((o: any) => o?.id).filter(Boolean));
  for (const o of dstOrders) {
    if (o?.id && !srcOrderIds.has(o.id)) {
      conflicts.push({
        category: 'order',
        id: String(o.id),
        reason: 'Order exists in target but not in backup snapshot',
        resolution: 'preserved_newer_target',
      });
    }
  }

  const srcTxs = Array.isArray(srcComm.transactions) ? srcComm.transactions : [];
  const dstTxs = Array.isArray(dstComm.transactions) ? dstComm.transactions : [];
  const srcTxIds = new Set(srcTxs.map((t: any) => t?.id).filter(Boolean));
  for (const t of dstTxs) {
    if (t?.id && !srcTxIds.has(t.id)) {
      conflicts.push({
        category: 'transaction',
        id: String(t.id),
        reason: 'Transaction exists in target but not in backup snapshot',
        resolution: 'preserved_newer_target',
      });
    }
  }

  const srcPrem = (srcExp.premiumAccounts && typeof srcExp.premiumAccounts === 'object' ? srcExp.premiumAccounts : {}) as Record<string, any>;
  const dstPrem = (dstExp.premiumAccounts && typeof dstExp.premiumAccounts === 'object' ? dstExp.premiumAccounts : {}) as Record<string, any>;
  for (const [accId, dstRec] of Object.entries(dstPrem)) {
    const srcRec = srcPrem[accId];
    if (!srcRec || (dstRec?.updatedAtMs || 0) > (srcRec?.updatedAtMs || 0)) {
      conflicts.push({
        category: 'premium',
        id: accId,
        reason: srcRec ? 'Target Premium record has newer updatedAtMs than backup' : 'Premium record exists only in target',
        resolution: 'preserved_newer_target',
      });
    }
  }

  return {
    hasConflicts: conflicts.length > 0,
    conflicts,
    sourceCounts: {
      accounts: Object.keys(srcAccounts).length,
      sessions: Object.keys(srcSessions).length,
      orders: srcOrders.length,
      transactions: srcTxs.length,
      premiumAccounts: Object.keys(srcPrem).length,
    },
    targetCounts: {
      accounts: Object.keys(dstAccounts).length,
      sessions: Object.keys(dstSessions).length,
      orders: dstOrders.length,
      transactions: dstTxs.length,
      premiumAccounts: Object.keys(dstPrem).length,
    },
  };
}

function createPreRecoveryRollbackSnapshot(targetDataDir: string, rollbackDir: string): void {
  fs.mkdirSync(rollbackDir, { recursive: true });
  const files: Array<{ name: string; bytes: number; sha256: string }> = [];
  for (const name of DATA_FILENAMES) {
    const src = path.join(targetDataDir, name);
    if (!fs.existsSync(src)) continue;
    const buf = fs.readFileSync(src);
    fs.writeFileSync(path.join(rollbackDir, name), buf);
    files.push({ name, bytes: buf.length, sha256: sha256Buffer(buf) });
  }
  const manifest = {
    version: 1,
    createdAt: Date.now(),
    isoTimestamp: new Date().toISOString(),
    label: 'pre_recovery_rollback',
    totalSha256: computeManifestTotalSha256(files),
    files,
  };
  fs.writeFileSync(path.join(rollbackDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
}

function mergeCharacterPreservingProgress(backupChar: any, targetChar: any): any {
  if (!targetChar) return backupChar;
  if (!backupChar) return targetChar;
  const tLvl = Number(targetChar.level || 1);
  const bLvl = Number(backupChar.level || 1);
  const tXp = Number(targetChar.xp || 0);
  const bXp = Number(backupChar.xp || 0);
  const tSeq = Number(targetChar.saveSeq || 0);
  const bSeq = Number(backupChar.saveSeq || 0);
  if (tLvl > bLvl || (tLvl === bLvl && tXp > bXp) || (tLvl === bLvl && tXp === bXp && tSeq >= bSeq)) {
    return targetChar;
  }
  return backupChar;
}

export function executeSafeRecovery(params: {
  snapshotDir: string;
  targetDataDir: string;
  authorized: boolean;
  confirmProductionTarget?: boolean;
  liveProductionDataDir?: string;
  preserveNewerRecords?: boolean;
  rollbackParentDir?: string;
  operator?: string;
}): SafeRecoveryResult {
  if (!params.authorized) {
    return { ok: false, verified: false, error: 'unauthorized_recovery', restoredFiles: [] };
  }
  const resolvedTarget = path.resolve(params.targetDataDir);
  if (
    params.liveProductionDataDir &&
    resolvedTarget === path.resolve(params.liveProductionDataDir) &&
    params.confirmProductionTarget !== true
  ) {
    return { ok: false, verified: false, error: 'production_confirmation_required', restoredFiles: [] };
  }

  const verification = verifySnapshotDirectoryIntegrity(params.snapshotDir);
  if (!verification.ok || !verification.manifest) {
    return {
      ok: false,
      verified: false,
      error: verification.reason || 'backup_verification_failed',
      restoredFiles: [],
    };
  }

  const conflictReport = detectRestoreConflicts({
    snapshotDir: params.snapshotDir,
    targetDataDir: resolvedTarget,
  });

  const rollbackDir = params.rollbackParentDir
    ? path.join(path.resolve(params.rollbackParentDir), `rollback-${Date.now()}`)
    : path.join(osTempRollbackRoot(), `er-rollback-${Date.now()}`);
  createPreRecoveryRollbackSnapshot(resolvedTarget, rollbackDir);

  fs.mkdirSync(resolvedTarget, { recursive: true });
  const preserveNewer = params.preserveNewerRecords !== false;
  const restoredFiles: string[] = [];

  try {
    // 1. portal-state.json
    const srcPortal = readJsonIfValid(path.join(params.snapshotDir, 'portal-state.json'));
    if (srcPortal) {
      const dstPortal = preserveNewer ? readJsonIfValid(path.join(resolvedTarget, 'portal-state.json')) : null;
      const mergedPortal = dstPortal
        ? {
            ...srcPortal,
            savedAt: Math.max(Number(srcPortal.savedAt || 0), Number(dstPortal.savedAt || 0), Date.now()),
            accounts: { ...(srcPortal.accounts || {}), ...(dstPortal.accounts || {}) },
            characterMeta: { ...(srcPortal.characterMeta || {}), ...(dstPortal.characterMeta || {}) },
            deletedCharacters: { ...(srcPortal.deletedCharacters || {}), ...(dstPortal.deletedCharacters || {}) },
            retiredAccounts: { ...(srcPortal.retiredAccounts || {}), ...(dstPortal.retiredAccounts || {}) },
            accountAliases: { ...(srcPortal.accountAliases || {}), ...(dstPortal.accountAliases || {}) },
          }
        : srcPortal;
      // Merge characterIds inside accounts without dropping any
      if (dstPortal?.accounts && srcPortal?.accounts) {
        for (const [accId, sAcc] of Object.entries(srcPortal.accounts as Record<string, any>)) {
          const dAcc = (dstPortal.accounts as Record<string, any>)[accId];
          if (dAcc && sAcc) {
            const combinedChars = Array.from(new Set([...(sAcc.characterIds || []), ...(dAcc.characterIds || [])]));
            mergedPortal.accounts[accId] = {
              ...((dAcc.lastLoginAt || 0) >= (sAcc.lastLoginAt || 0) ? dAcc : sAcc),
              characterIds: combinedChars,
            };
          }
        }
      }
      const wr = safeWriteJsonAtomic({
        filePath: path.join(resolvedTarget, 'portal-state.json'),
        backupPath: path.join(resolvedTarget, 'portal-state.json.bak'),
        payload: mergedPortal,
        forceWrite: true,
      });
      if (!wr.ok) throw new Error(wr.reason || 'portal_restore_write_failed');
      restoredFiles.push('portal-state.json');
    }

    // 2. world-state.json
    const srcWorld = readJsonIfValid(path.join(params.snapshotDir, 'world-state.json'));
    if (srcWorld) {
      const dstWorld = preserveNewer ? readJsonIfValid(path.join(resolvedTarget, 'world-state.json')) : null;
      const mergedSessions: Record<string, any> = { ...(srcWorld.sessions || {}) };
      if (dstWorld?.sessions) {
        for (const [cid, dChar] of Object.entries(dstWorld.sessions as Record<string, any>)) {
          mergedSessions[cid] = mergeCharacterPreservingProgress(mergedSessions[cid], dChar);
        }
      }
      const mergedWorld = dstWorld
        ? {
            ...srcWorld,
            savedAt: Math.max(Number(srcWorld.savedAt || 0), Number(dstWorld.savedAt || 0), Date.now()),
            sessions: mergedSessions,
            equipUids: { ...(srcWorld.equipUids || {}), ...(dstWorld.equipUids || {}) },
          }
        : srcWorld;
      const wr = safeWriteJsonAtomic({
        filePath: path.join(resolvedTarget, 'world-state.json'),
        backupPath: path.join(resolvedTarget, 'world-state.json.bak'),
        payload: mergedWorld,
        forceWrite: true,
      });
      if (!wr.ok) throw new Error(wr.reason || 'world_restore_write_failed');
      restoredFiles.push('world-state.json');
    }

    // 3. commercial_state.json
    const srcComm = readJsonIfValid(path.join(params.snapshotDir, 'commercial_state.json'));
    if (srcComm) {
      const dstComm = preserveNewer ? readJsonIfValid(path.join(resolvedTarget, 'commercial_state.json')) : null;
      let mergedComm = srcComm;
      if (dstComm) {
        const ordersById = new Map<string, any>();
        for (const o of [...(srcComm.orders || []), ...(dstComm.orders || [])]) {
          if (!o?.id) continue;
          const prev = ordersById.get(o.id);
          if (!prev || Number(o.updatedAtMs || 0) >= Number(prev.updatedAtMs || 0)) {
            ordersById.set(o.id, o);
          }
        }
        const txById = new Map<string, any>();
        for (const t of [...(srcComm.transactions || []), ...(dstComm.transactions || [])]) {
          if (t?.id) txById.set(t.id, t);
        }
        mergedComm = {
          ...srcComm,
          savedAt: Math.max(Number(srcComm.savedAt || 0), Number(dstComm.savedAt || 0), Date.now()),
          orders: Array.from(ordersById.values()),
          transactions: Array.from(txById.values()),
          guildBanks: { ...(srcComm.guildBanks || {}), ...(dstComm.guildBanks || {}) },
          houseChests: { ...(srcComm.houseChests || {}), ...(dstComm.houseChests || {}) },
        };
      }
      const wr = safeWriteJsonAtomic({
        filePath: path.join(resolvedTarget, 'commercial_state.json'),
        backupPath: path.join(resolvedTarget, 'commercial_state.json.bak'),
        payload: mergedComm,
        pretty: true,
        forceWrite: true,
      });
      if (!wr.ok) throw new Error(wr.reason || 'commercial_restore_write_failed');
      restoredFiles.push('commercial_state.json');
    }

    // 4. expansion_state.json
    const srcExp = readJsonIfValid(path.join(params.snapshotDir, 'expansion_state.json'));
    if (srcExp) {
      const dstExp = preserveNewer ? readJsonIfValid(path.join(resolvedTarget, 'expansion_state.json')) : null;
      const mergedPrem: Record<string, any> = { ...(srcExp.premiumAccounts || {}) };
      if (dstExp?.premiumAccounts) {
        for (const [aid, dRec] of Object.entries(dstExp.premiumAccounts as Record<string, any>)) {
          const sRec = mergedPrem[aid];
          if (!sRec || Number(dRec?.updatedAtMs || 0) >= Number(sRec?.updatedAtMs || 0)) {
            mergedPrem[aid] = dRec;
          }
        }
      }
      const mergedExp = dstExp
        ? {
            ...srcExp,
            savedAt: Math.max(Number(srcExp.savedAt || 0), Number(dstExp.savedAt || 0), Date.now()),
            premiumAccounts: mergedPrem,
            houses: { ...(srcExp.houses || {}), ...(dstExp.houses || {}) },
            appliedEntitlementKeys: { ...(srcExp.appliedEntitlementKeys || {}), ...(dstExp.appliedEntitlementKeys || {}) },
          }
        : srcExp;
      const wr = safeWriteJsonAtomic({
        filePath: path.join(resolvedTarget, 'expansion_state.json'),
        backupPath: path.join(resolvedTarget, 'expansion_state.json.bak'),
        payload: mergedExp,
        pretty: true,
        forceWrite: true,
      });
      if (!wr.ok) throw new Error(wr.reason || 'expansion_restore_write_failed');
      restoredFiles.push('expansion_state.json');
    }

    // 5. Append recovery event to audit-log.jsonl inside targetDataDir
    const recoveryEntry = JSON.stringify({
      id: `aud_rec_${Date.now().toString(36)}`,
      timestamp: Date.now(),
      event: 'recovery_executed',
      actor: params.operator || 'admin',
      detail: `Recovered ${restoredFiles.join(', ')} (conflicts=${conflictReport.conflicts.length}, rollback=${path.basename(rollbackDir)})`,
      severity: 'info',
    });
    fs.appendFileSync(path.join(resolvedTarget, 'audit-log.jsonl'), `${recoveryEntry}\n`, 'utf8');

    return {
      ok: true,
      verified: true,
      rollbackDir,
      restoredFiles,
      conflictReport,
    };
  } catch (err) {
    return {
      ok: false,
      verified: false,
      rollbackDir,
      restoredFiles,
      conflictReport,
      error: err instanceof Error ? err.message : 'recovery_failed',
    };
  }
}

export function rollbackSafeRecovery(params: {
  rollbackDir: string;
  targetDataDir: string;
  authorized: boolean;
}): SafeRecoveryResult {
  if (!params.authorized) {
    return { ok: false, verified: false, error: 'unauthorized_rollback', restoredFiles: [] };
  }
  const verify = verifySnapshotDirectoryIntegrity(params.rollbackDir);
  if (!verify.ok || !verify.manifest) {
    return { ok: false, verified: false, error: verify.reason || 'invalid_rollback_snapshot', restoredFiles: [] };
  }
  const resolvedTarget = path.resolve(params.targetDataDir);
  fs.mkdirSync(resolvedTarget, { recursive: true });
  const restoredFiles: string[] = [];
  for (const f of verify.manifest.files) {
    const safeName = path.basename(f.name);
    const src = path.join(params.rollbackDir, safeName);
    const dest = path.join(resolvedTarget, safeName);
    const buf = fs.readFileSync(src);
    const tmp = `${dest}.rb.tmp`;
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, dest);
    restoredFiles.push(safeName);
  }
  return { ok: true, verified: true, restoredFiles };
}

function osTempRollbackRoot(): string {
  return process.env.TMPDIR || process.env.TEMP || '/tmp';
}
