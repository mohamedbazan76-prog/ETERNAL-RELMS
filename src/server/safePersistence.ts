import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface SafeWriteResult {
  ok: boolean;
  reason?: string;
  error?: string;
  bytesWritten?: number;
}

export interface SafeLoadResult<T> {
  ok: boolean;
  source: 'primary' | 'backup' | 'snapshot' | 'none' | 'corrupt_quarantined';
  data: T | null;
  quarantinedPath?: string;
  corruptPrimary?: boolean;
  error?: string;
}

export interface SafeWriteOptions<T> {
  filePath: string;
  backupPath?: string;
  payload: T;
  pretty?: boolean;
  forceWrite?: boolean;
  allowEmptyOverwrite?: boolean;
  quarantinedWithoutRecovery?: boolean;
  validatePayload?: (payload: T) => boolean;
  isExistingNonEmpty?: (existing: T) => boolean;
  isIncomingEmpty?: (payload: T) => boolean;
  extractTimestamp?: (obj: T) => number | null;
  onEvent?: (kind: string, detail: string) => void;
}

export function sha256Buffer(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function computeManifestTotalSha256(
  files: Array<{ name: string; bytes: number; sha256: string }>
): string {
  const canonical = [...files]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((f) => `${f.name}:${f.bytes}:${f.sha256}`)
    .join('\n');
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

export function parseJsonStrict<T = Record<string, unknown>>(raw: string): T | null {
  if (!raw || !raw.trim()) return null;
  const parsed = JSON.parse(raw) as T;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }
  return parsed;
}

export function verifyFileParsesAsJson(filePath: string): boolean {
  try {
    if (!fs.existsSync(filePath)) return false;
    const raw = fs.readFileSync(filePath, 'utf8');
    return parseJsonStrict(raw) !== null;
  } catch {
    return false;
  }
}

export function safeWriteJsonAtomic<T>(opts: SafeWriteOptions<T>): SafeWriteResult {
  const {
    filePath,
    backupPath,
    payload,
    pretty = false,
    forceWrite = false,
    allowEmptyOverwrite = false,
    quarantinedWithoutRecovery = false,
    validatePayload,
    isExistingNonEmpty,
    isIncomingEmpty,
    extractTimestamp,
    onEvent,
  } = opts;

  if (validatePayload && !validatePayload(payload)) {
    onEvent?.('payload_validation_failed', `Refused invalid payload write to ${path.basename(filePath)}`);
    return { ok: false, reason: 'payload_validation_failed' };
  }

  const incomingEmpty = isIncomingEmpty ? isIncomingEmpty(payload) : false;
  if (quarantinedWithoutRecovery && incomingEmpty && !allowEmptyOverwrite) {
    onEvent?.(
      'quarantined_empty_write_blocked',
      `Blocked empty write to ${path.basename(filePath)} while corrupt primary awaits recovery`
    );
    return { ok: false, reason: 'quarantined_empty_write_blocked' };
  }

  let serialized: string;
  try {
    serialized = pretty ? JSON.stringify(payload, null, 2) : JSON.stringify(payload);
    // Verify serialized output parses back cleanly as a non-null JSON object
    const reparsed = parseJsonStrict<T>(serialized);
    if (!reparsed) {
      return { ok: false, reason: 'serialized_json_invalid' };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'serialize_error';
    onEvent?.('serialize_failed', `Serialization error for ${path.basename(filePath)}: ${msg}`);
    return { ok: false, reason: 'serialize_failed', error: msg };
  }

  const dir = path.dirname(filePath);
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;

  try {
    if (fs.existsSync(filePath)) {
      const existingRaw = fs.readFileSync(filePath, 'utf8');
      let existingParsed: T | null = null;
      let existingCorrupt = false;
      try {
        existingParsed = parseJsonStrict<T>(existingRaw);
        if (!existingParsed && existingRaw.trim().length > 0) existingCorrupt = true;
      } catch {
        existingCorrupt = true;
      }

      if (existingCorrupt && incomingEmpty && !allowEmptyOverwrite) {
        onEvent?.(
          'empty_overwrite_blocked',
          `Blocked empty write over corrupted existing ${path.basename(filePath)}`
        );
        return { ok: false, reason: 'empty_overwrite_over_corrupt_blocked' };
      }

      if (existingParsed) {
        if (!allowEmptyOverwrite && incomingEmpty && isExistingNonEmpty?.(existingParsed)) {
          onEvent?.(
            'empty_overwrite_blocked',
            `Blocked empty overwrite of non-empty ${path.basename(filePath)}`
          );
          return { ok: false, reason: 'empty_overwrite_blocked' };
        }
        if (!forceWrite && extractTimestamp) {
          const existingTs = extractTimestamp(existingParsed);
          const incomingTs = extractTimestamp(payload);
          if (
            typeof existingTs === 'number' &&
            Number.isFinite(existingTs) &&
            typeof incomingTs === 'number' &&
            Number.isFinite(incomingTs) &&
            incomingTs < existingTs
          ) {
            onEvent?.(
              'stale_timestamp_blocked',
              `Blocked stale write to ${path.basename(filePath)} (incoming=${incomingTs} < existing=${existingTs})`
            );
            return { ok: false, reason: 'stale_timestamp_blocked' };
          }
        }
      }
    }

    fs.mkdirSync(dir, { recursive: true });
    const expectedBytes = Buffer.byteLength(serialized, 'utf8');
    fs.writeFileSync(tmpPath, serialized, 'utf8');
    const stat = fs.statSync(tmpPath);
    if (stat.size !== expectedBytes) {
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        // ignore cleanup
      }
      onEvent?.('tmp_size_mismatch', `Temporary write size mismatch for ${path.basename(filePath)}`);
      return { ok: false, reason: 'tmp_size_mismatch' };
    }

    // Only refresh .bak from primary when the current primary itself parses validly
    if (backupPath && verifyFileParsesAsJson(filePath)) {
      try {
        fs.copyFileSync(filePath, backupPath);
      } catch {
        // non-fatal .bak refresh failure
      }
    }

    fs.renameSync(tmpPath, filePath);
    return { ok: true, bytesWritten: expectedBytes };
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    const msg = err instanceof Error ? err.message : 'write_failed';
    onEvent?.('write_failed', `Failed writing ${path.basename(filePath)}: ${msg}`);
    return { ok: false, reason: 'write_failed', error: msg };
  }
}

export function safeLoadJsonWithRecovery<T>(opts: {
  filePath: string;
  backupPath?: string;
  findSnapshotFallback?: () => string | null;
  validateLoaded?: (parsed: T) => boolean;
  quarantineOnCorrupt?: boolean;
}): SafeLoadResult<T> {
  const { filePath, backupPath, findSnapshotFallback, validateLoaded, quarantineOnCorrupt = true } = opts;

  const tryRead = (candidate: string): { data: T | null; corrupt: boolean; error?: string } => {
    try {
      if (!fs.existsSync(candidate)) return { data: null, corrupt: false };
      const raw = fs.readFileSync(candidate, 'utf8');
      if (!raw || !raw.trim()) return { data: null, corrupt: true, error: 'empty_file' };
      const parsed = parseJsonStrict<T>(raw);
      if (!parsed) return { data: null, corrupt: true, error: 'invalid_root_type' };
      if (validateLoaded && !validateLoaded(parsed)) {
        return { data: null, corrupt: true, error: 'validation_failed' };
      }
      return { data: parsed, corrupt: false };
    } catch (err) {
      return { data: null, corrupt: true, error: err instanceof Error ? err.message : 'parse_error' };
    }
  };

  const primary = tryRead(filePath);
  if (primary.data) {
    return { ok: true, source: 'primary', data: primary.data };
  }

  if (backupPath) {
    const bak = tryRead(backupPath);
    if (bak.data) {
      return { ok: true, source: 'backup', data: bak.data, corruptPrimary: primary.corrupt };
    }
  }

  const snapPath = findSnapshotFallback?.();
  if (snapPath) {
    const snap = tryRead(snapPath);
    if (snap.data) {
      return { ok: true, source: 'snapshot', data: snap.data, corruptPrimary: primary.corrupt };
    }
  }

  if (primary.corrupt) {
    let quarantinedPath: string | undefined;
    if (quarantineOnCorrupt && fs.existsSync(filePath)) {
      quarantinedPath = `${filePath}.corrupt.${Date.now()}.bak`;
      try {
        fs.copyFileSync(filePath, quarantinedPath);
      } catch {
        quarantinedPath = undefined;
      }
    }
    return {
      ok: false,
      source: 'corrupt_quarantined',
      data: null,
      corruptPrimary: true,
      quarantinedPath,
      error: primary.error,
    };
  }

  return { ok: true, source: 'none', data: null };
}
