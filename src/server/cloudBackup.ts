import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  getEnvironmentIdentity,
  validateBackupTargetCompatibility,
  type EnvironmentIdentity,
} from './envIdentity.ts';
import { computeManifestTotalSha256 } from './safePersistence.ts';

export type CloudBackupOperationalStatus =
  | 'QUEUED'
  | 'UPLOADING'
  | 'VERIFIED'
  | 'FAILED'
  | 'RESTORE_TESTED';

export interface CloudBackupFileEntry {
  name: string;
  bytes: number;
  sha256: string;
}

export interface CloudBackupManifest {
  version: number;
  schemaVersion?: number;
  backupId?: string;
  createdAt: number;
  isoTimestamp: string;
  label: string;
  tier: 'frequent' | 'daily' | 'weekly';
  environmentId?: string;
  firebaseProjectId: string;
  firestoreDatabaseId: string;
  nodeEnv: string;
  accountsCount: number;
  sessionsCount: number;
  totalSha256?: string;
  files: CloudBackupFileEntry[];
}

export interface PendingCloudUpload {
  snapshotName: string;
  snapshotDir: string;
  tier: 'frequent' | 'daily' | 'weekly';
  environmentId: string;
  createdAt: number;
  attempts: number;
  nextRetryAt: number;
  lastError: string | null;
}

export interface BucketSecurityInspection {
  bucket: string;
  accessible: boolean;
  statusCode?: number;
  uniformBucketLevelAccess: boolean;
  publicAccessPrevention: string | null;
  versioningEnabled: boolean;
  retentionSeconds: number;
  retentionMin30Days: boolean;
  location: string | null;
  storageClass: string | null;
  errors: string[];
}

export interface CloudUploadResult {
  ok: boolean;
  verified: boolean;
  queued: boolean;
  bucket: string | null;
  objectPrefix: string | null;
  manifestSha256: string | null;
  error?: string;
  statusCode?: number;
}

export interface CloudRestoreResult {
  ok: boolean;
  verified: boolean;
  restoredDir: string | null;
  manifest: CloudBackupManifest | null;
  restoredFiles: string[];
  error?: string;
  reasons?: string[];
}

const MIN_RETENTION_SECONDS = 30 * 24 * 60 * 60; // 30 days
const BACKOFF_BASE_MS = 30_000;
const BACKOFF_MAX_MS = 30 * 60_000;

function sha256Buffer(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function getGcsApiBase(): string {
  const custom = (process.env.ER_GCS_API_BASE || '').trim();
  const allowCustom = process.env.NODE_ENV === 'test' || process.env.ER_ALLOW_CUSTOM_GCS_ENDPOINT === '1';
  if (custom && allowCustom) {
    return custom.replace(/\/+$/, '');
  }
  return 'https://storage.googleapis.com';
}

function shouldSkipMetadataToken(): boolean {
  return (
    process.env.ER_GCS_DISABLE_METADATA_AUTH === '1' &&
    (process.env.NODE_ENV === 'test' || process.env.ER_ALLOW_CUSTOM_GCS_ENDPOINT === '1')
  );
}

let cachedToken: { token: string; expiresAt: number } | null = null;

async function getAccessToken(): Promise<{ token: string | null; error?: string }> {
  if (shouldSkipMetadataToken()) {
    return { token: 'test-token' };
  }
  const now = Date.now();
  if (cachedToken && cachedToken.expiresAt > now + 30_000) {
    return { token: cachedToken.token };
  }
  try {
    const res = await fetch(
      'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
      {
        headers: { 'Metadata-Flavor': 'Google' },
        signal: AbortSignal.timeout(4000),
      }
    );
    if (!res.ok) {
      return { token: null, error: `metadata_token_http_${res.status}` };
    }
    const body = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!body.access_token) {
      return { token: null, error: 'metadata_token_missing' };
    }
    const ttlMs = Math.max(60, Number(body.expires_in) || 300) * 1000;
    cachedToken = { token: body.access_token, expiresAt: now + ttlMs };
    return { token: body.access_token };
  } catch (err) {
    return { token: null, error: err instanceof Error ? err.message : 'metadata_token_unavailable' };
  }
}

export class CloudBackupService {
  private dataDir: string;
  private queueFile: string;
  private pendingUploads: PendingCloudUpload[] = [];
  private retryTimer: NodeJS.Timeout | null = null;
  private uploading = false;

  public lastSuccessfulCloudBackupAt: number | null = null;
  public lastVerifiedCloudBackupChecksum: string | null = null;
  public lastSuccessfulRestoreTestAt: number | null = null;
  public lastCloudError: string | null = null;
  public lastCloudStatus: 'not_configured' | 'connected' | 'access_denied' | 'error' | 'pending_retry' =
    'not_configured';
  public failedBackupUploads = 0;

  constructor(dataDir: string) {
    this.dataDir = dataDir;
    this.queueFile = path.join(dataDir, 'cloud-backup-queue.json');
    this.loadQueue();
  }

  private getIdentity(): EnvironmentIdentity {
    return getEnvironmentIdentity();
  }

  private loadQueue() {
    try {
      if (!fs.existsSync(this.queueFile)) return;
      const parsed = JSON.parse(fs.readFileSync(this.queueFile, 'utf8')) as {
        pendingUploads?: PendingCloudUpload[];
        lastSuccessfulCloudBackupAt?: number | null;
        lastVerifiedCloudBackupChecksum?: string | null;
        lastSuccessfulRestoreTestAt?: number | null;
      };
      if (Array.isArray(parsed.pendingUploads)) {
        this.pendingUploads = parsed.pendingUploads.filter(
          (p) => p && typeof p.snapshotName === 'string' && typeof p.snapshotDir === 'string'
        );
      }
      if (typeof parsed.lastSuccessfulCloudBackupAt === 'number') {
        this.lastSuccessfulCloudBackupAt = parsed.lastSuccessfulCloudBackupAt;
      }
      if (typeof parsed.lastVerifiedCloudBackupChecksum === 'string') {
        this.lastVerifiedCloudBackupChecksum = parsed.lastVerifiedCloudBackupChecksum;
      }
      if (typeof parsed.lastSuccessfulRestoreTestAt === 'number') {
        this.lastSuccessfulRestoreTestAt = parsed.lastSuccessfulRestoreTestAt;
      }
    } catch {
      // keep clean defaults if queue unreadable
    }
  }

  private saveQueue() {
    try {
      fs.mkdirSync(this.dataDir, { recursive: true });
      const tmp = `${this.queueFile}.tmp`;
      const serialized = JSON.stringify(
        {
          version: 1,
          updatedAt: Date.now(),
          lastSuccessfulCloudBackupAt: this.lastSuccessfulCloudBackupAt,
          lastVerifiedCloudBackupChecksum: this.lastVerifiedCloudBackupChecksum,
          lastSuccessfulRestoreTestAt: this.lastSuccessfulRestoreTestAt,
          pendingUploads: this.pendingUploads,
        },
        null,
        2
      );
      const expectedBytes = Buffer.byteLength(serialized, 'utf8');
      fs.writeFileSync(tmp, serialized, 'utf8');
      if (fs.statSync(tmp).size !== expectedBytes) {
        fs.unlinkSync(tmp);
        return;
      }
      fs.renameSync(tmp, this.queueFile);
    } catch {
      // non-fatal
    }
  }

  public getOperationalStatus(): CloudBackupOperationalStatus {
    const identity = this.getIdentity();
    if (this.uploading) {
      return 'UPLOADING';
    }
    if (
      this.lastCloudStatus === 'access_denied' ||
      this.lastCloudStatus === 'error' ||
      this.lastCloudStatus === 'pending_retry' ||
      this.pendingUploads.some((p) => p.attempts > 0 && Boolean(p.lastError))
    ) {
      return 'FAILED';
    }
    if (
      this.lastSuccessfulRestoreTestAt &&
      (!this.lastSuccessfulCloudBackupAt || this.lastSuccessfulRestoreTestAt >= this.lastSuccessfulCloudBackupAt) &&
      this.pendingUploads.length === 0 &&
      !this.lastCloudError
    ) {
      return 'RESTORE_TESTED';
    }
    if (!identity.cloudBackupBucket || !this.lastSuccessfulCloudBackupAt || !this.lastVerifiedCloudBackupChecksum) {
      return this.failedBackupUploads > 0 ? 'FAILED' : 'QUEUED';
    }
    if (this.lastCloudStatus === 'connected' && this.pendingUploads.length === 0) {
      return 'VERIFIED';
    }
    return 'QUEUED';
  }

  public getStatusSnapshot() {
    const identity = this.getIdentity();
    if (!identity.cloudBackupBucket && this.lastCloudStatus !== 'access_denied') {
      this.lastCloudStatus = 'not_configured';
    }
    return {
      configured: Boolean(identity.cloudBackupBucket),
      bucket: identity.cloudBackupBucket,
      prefix: identity.cloudBackupPrefix,
      status: identity.cloudBackupBucket ? this.lastCloudStatus : 'not_configured',
      operationalStatus: this.getOperationalStatus(),
      lastSuccessfulCloudBackupAt: this.lastSuccessfulCloudBackupAt,
      lastVerifiedCloudBackupChecksum: this.lastVerifiedCloudBackupChecksum,
      lastSuccessfulRestoreTestAt: this.lastSuccessfulRestoreTestAt,
      pendingBackupUploads: this.pendingUploads.length,
      failedBackupUploads: this.failedBackupUploads,
      lastCloudError: this.lastCloudError,
      pendingQueue: this.pendingUploads.map((p) => ({
        snapshotName: p.snapshotName,
        tier: p.tier,
        operationalStatus: p.attempts > 0 && p.lastError ? ('FAILED' as const) : ('QUEUED' as const),
        attempts: p.attempts,
        nextRetryAt: p.nextRetryAt,
        lastError: p.lastError,
      })),
    };
  }

  public async inspectBucketSecurityPolicy(bucketOverride?: string): Promise<BucketSecurityInspection> {
    const identity = this.getIdentity();
    const bucket = bucketOverride || identity.cloudBackupBucket;
    if (!bucket) {
      return {
        bucket: '',
        accessible: false,
        uniformBucketLevelAccess: false,
        publicAccessPrevention: null,
        versioningEnabled: false,
        retentionSeconds: 0,
        retentionMin30Days: false,
        location: null,
        storageClass: null,
        errors: ['cloud_backup_bucket_not_configured'],
      };
    }
    const auth = await getAccessToken();
    if (!auth.token) {
      return {
        bucket,
        accessible: false,
        uniformBucketLevelAccess: false,
        publicAccessPrevention: null,
        versioningEnabled: false,
        retentionSeconds: 0,
        retentionMin30Days: false,
        location: null,
        storageClass: null,
        errors: [auth.error || 'auth_unavailable'],
      };
    }
    try {
      const apiBase = getGcsApiBase();
      const res = await fetch(`${apiBase}/storage/v1/b/${encodeURIComponent(bucket)}`, {
        headers: { Authorization: `Bearer ${auth.token}` },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          this.lastCloudStatus = 'access_denied';
        }
        return {
          bucket,
          accessible: false,
          statusCode: res.status,
          uniformBucketLevelAccess: false,
          publicAccessPrevention: null,
          versioningEnabled: false,
          retentionSeconds: 0,
          retentionMin30Days: false,
          location: null,
          storageClass: null,
          errors: [`gcs_bucket_get_http_${res.status}`],
        };
      }
      const data = (await res.json()) as {
        location?: string;
        storageClass?: string;
        iamConfiguration?: {
          uniformBucketLevelAccess?: { enabled?: boolean };
          publicAccessPrevention?: string;
        };
        versioning?: { enabled?: boolean };
        retentionPolicy?: { retentionPeriod?: string | number };
      };
      const ubla = Boolean(data.iamConfiguration?.uniformBucketLevelAccess?.enabled);
      const pap = data.iamConfiguration?.publicAccessPrevention || null;
      const versioningEnabled = Boolean(data.versioning?.enabled);
      const retentionSeconds = Number(data.retentionPolicy?.retentionPeriod || 0);
      const retentionMin30Days = Number.isFinite(retentionSeconds) && retentionSeconds >= MIN_RETENTION_SECONDS;
      const errors: string[] = [];
      if (!ubla) errors.push('uniform_bucket_level_access_disabled');
      if (pap !== 'enforced') errors.push('public_access_prevention_not_enforced');
      if (!versioningEnabled) errors.push('object_versioning_disabled');
      if (!retentionMin30Days) errors.push('retention_policy_under_30_days');
      return {
        bucket,
        accessible: true,
        statusCode: 200,
        uniformBucketLevelAccess: ubla,
        publicAccessPrevention: pap,
        versioningEnabled,
        retentionSeconds: Number.isFinite(retentionSeconds) ? retentionSeconds : 0,
        retentionMin30Days,
        location: data.location || null,
        storageClass: data.storageClass || null,
        errors,
      };
    } catch (err) {
      return {
        bucket,
        accessible: false,
        uniformBucketLevelAccess: false,
        publicAccessPrevention: null,
        versioningEnabled: false,
        retentionSeconds: 0,
        retentionMin30Days: false,
        location: null,
        storageClass: null,
        errors: [err instanceof Error ? err.message : 'bucket_inspect_error'],
      };
    }
  }

  public enqueueSnapshot(snapshotDir: string, tier: 'frequent' | 'daily' | 'weekly'): void {
    const identity = this.getIdentity();
    if (!identity.cloudBackupBucket) {
      this.lastCloudStatus = 'not_configured';
      return;
    }
    const snapshotName = path.basename(snapshotDir);
    if (this.pendingUploads.some((p) => p.snapshotName === snapshotName)) return;
    this.pendingUploads.push({
      snapshotName,
      snapshotDir,
      tier,
      environmentId: identity.environmentId,
      createdAt: Date.now(),
      attempts: 0,
      nextRetryAt: Date.now(),
      lastError: null,
    });
    this.saveQueue();
    this.scheduleRetry(100);
  }

  private scheduleRetry(delayMs: number) {
    if (this.retryTimer) return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.flushPendingUploads();
    }, delayMs);
    this.retryTimer.unref?.();
  }

  public async uploadSnapshot(snapshotDir: string): Promise<CloudUploadResult> {
    const identity = this.getIdentity();
    if (!identity.cloudBackupBucket) {
      this.lastCloudStatus = 'not_configured';
      return {
        ok: false,
        verified: false,
        queued: false,
        bucket: null,
        objectPrefix: null,
        manifestSha256: null,
        error: 'cloud_backup_bucket_not_configured',
      };
    }
    const manifestPath = path.join(snapshotDir, 'manifest.json');
    if (!fs.existsSync(manifestPath)) {
      return {
        ok: false,
        verified: false,
        queued: false,
        bucket: identity.cloudBackupBucket,
        objectPrefix: null,
        manifestSha256: null,
        error: 'missing_local_manifest',
      };
    }
    let manifestBuf: Buffer;
    let manifest: CloudBackupManifest;
    try {
      manifestBuf = fs.readFileSync(manifestPath);
      manifest = JSON.parse(manifestBuf.toString('utf8')) as CloudBackupManifest;
    } catch {
      return {
        ok: false,
        verified: false,
        queued: false,
        bucket: identity.cloudBackupBucket,
        objectPrefix: null,
        manifestSha256: null,
        error: 'invalid_local_manifest',
      };
    }

    const auth = await getAccessToken();
    if (!auth.token) {
      this.lastCloudStatus = 'error';
      this.lastCloudError = auth.error || 'auth_unavailable';
      this.failedBackupUploads += 1;
      return {
        ok: false,
        verified: false,
        queued: true,
        bucket: identity.cloudBackupBucket,
        objectPrefix: null,
        manifestSha256: null,
        error: this.lastCloudError,
      };
    }

    const snapshotName = path.basename(snapshotDir);
    const tier = manifest.tier || 'frequent';
    const objectPrefix = `${identity.cloudBackupPrefix}/${tier}/${snapshotName}`;
    const bucket = identity.cloudBackupBucket;
    const apiBase = getGcsApiBase();

    try {
      // 1. Validate local files & SHA-256 before uploading anything
      const payloadFiles: { name: string; buf: Buffer; sha256: string; contentType: string }[] = [];
      for (const f of manifest.files) {
        const safeName = path.basename(f.name);
        const full = path.resolve(snapshotDir, safeName);
        if (!full.startsWith(path.resolve(snapshotDir) + path.sep) || !fs.existsSync(full)) {
          throw new Error(`missing_local_file:${safeName}`);
        }
        const buf = fs.readFileSync(full);
        const digest = sha256Buffer(buf);
        if (buf.length !== f.bytes || digest !== f.sha256) {
          throw new Error(`local_checksum_mismatch:${safeName}`);
        }
        payloadFiles.push({
          name: safeName,
          buf,
          sha256: digest,
          contentType: safeName.endsWith('.json') ? 'application/json' : 'application/x-ndjson',
        });
      }

      const manifestSha256 = sha256Buffer(manifestBuf);

      // 2. Upload all data files, then manifest.json last as commit marker
      const allToUpload = [
        ...payloadFiles,
        {
          name: 'manifest.json',
          buf: manifestBuf,
          sha256: manifestSha256,
          contentType: 'application/json',
        },
      ];

      for (const item of allToUpload) {
        const objectName = `${objectPrefix}/${item.name}`;
        const uploadUrl = `${apiBase}/upload/storage/v1/b/${encodeURIComponent(
          bucket
        )}/o?uploadType=media&name=${encodeURIComponent(objectName)}`;
        const upRes = await fetch(uploadUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${auth.token}`,
            'Content-Type': item.contentType,
            'x-goog-meta-sha256': item.sha256,
            'x-goog-meta-environment-id': identity.environmentId,
            'x-goog-meta-firebase-project-id': identity.firebaseProjectId,
            'x-goog-meta-firestore-database-id': identity.firestoreDatabaseId,
          },
          body: new Uint8Array(item.buf),
          signal: AbortSignal.timeout(20_000),
        });
        if (!upRes.ok) {
          if (upRes.status === 401 || upRes.status === 403) {
            this.lastCloudStatus = 'access_denied';
          } else {
            this.lastCloudStatus = 'error';
          }
          const msg = `gcs_upload_http_${upRes.status}:${item.name}`;
          this.lastCloudError = msg;
          this.failedBackupUploads += 1;
          return {
            ok: false,
            verified: false,
            queued: true,
            bucket,
            objectPrefix,
            manifestSha256: null,
            error: msg,
            statusCode: upRes.status,
          };
        }
      }

      // 3. Remote verification: existence, size, and SHA-256 read-back check BEFORE marking success
      for (const item of allToUpload) {
        const objectName = `${objectPrefix}/${item.name}`;
        const metaUrl = `${apiBase}/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(objectName)}`;
        const metaRes = await fetch(metaUrl, {
          headers: { Authorization: `Bearer ${auth.token}` },
          signal: AbortSignal.timeout(10_000),
        });
        if (!metaRes.ok) {
          throw new Error(`remote_verify_meta_http_${metaRes.status}:${item.name}`);
        }
        const meta = (await metaRes.json()) as {
          size?: string | number;
          metadata?: Record<string, string>;
        };
        const remoteSize = Number(meta.size);
        if (!Number.isFinite(remoteSize) || remoteSize !== item.buf.length) {
          throw new Error(`remote_verify_size_mismatch:${item.name}`);
        }
        const dlUrl = `${apiBase}/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(
          objectName
        )}?alt=media`;
        const dlRes = await fetch(dlUrl, {
          headers: { Authorization: `Bearer ${auth.token}` },
          signal: AbortSignal.timeout(20_000),
        });
        if (!dlRes.ok) {
          throw new Error(`remote_verify_download_http_${dlRes.status}:${item.name}`);
        }
        const downloaded = Buffer.from(await dlRes.arrayBuffer());
        if (downloaded.length !== item.buf.length || sha256Buffer(downloaded) !== item.sha256) {
          throw new Error(`remote_verify_sha256_mismatch:${item.name}`);
        }
      }

      this.lastSuccessfulCloudBackupAt = Date.now();
      this.lastVerifiedCloudBackupChecksum = manifestSha256;
      this.lastCloudStatus = 'connected';
      this.lastCloudError = null;
      this.pendingUploads = this.pendingUploads.filter((p) => p.snapshotName !== snapshotName);
      this.saveQueue();
      return {
        ok: true,
        verified: true,
        queued: false,
        bucket,
        objectPrefix,
        manifestSha256,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'cloud_upload_error';
      this.failedBackupUploads += 1;
      this.lastCloudError = msg;
      this.lastCloudStatus = this.lastCloudStatus === 'access_denied' ? 'access_denied' : 'pending_retry';
      return {
        ok: false,
        verified: false,
        queued: true,
        bucket,
        objectPrefix,
        manifestSha256: null,
        error: msg,
      };
    }
  }

  public async flushPendingUploads(): Promise<{ processed: number; succeeded: number; remaining: number }> {
    const identity = this.getIdentity();
    if (!identity.cloudBackupBucket || this.uploading) {
      return { processed: 0, succeeded: 0, remaining: this.pendingUploads.length };
    }
    this.uploading = true;
    let processed = 0;
    let succeeded = 0;
    try {
      const now = Date.now();
      const due = this.pendingUploads.filter((p) => p.nextRetryAt <= now);
      for (const item of due) {
        processed += 1;
        const result = await this.uploadSnapshot(item.snapshotDir);
        if (result.ok && result.verified) {
          succeeded += 1;
          continue;
        }
        item.attempts += 1;
        item.lastError = result.error || 'upload_failed';
        const delay = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * Math.pow(2, Math.min(item.attempts - 1, 6)));
        item.nextRetryAt = Date.now() + delay;
      }
      this.saveQueue();
      const nextDue = this.pendingUploads.reduce((min, p) => Math.min(min, p.nextRetryAt), Infinity);
      if (Number.isFinite(nextDue)) {
        this.scheduleRetry(Math.max(1000, nextDue - Date.now()));
      }
    } finally {
      this.uploading = false;
    }
    return { processed, succeeded, remaining: this.pendingUploads.length };
  }

  public async restoreSnapshotFromCloud(params: {
    objectPrefix: string;
    targetDataDir: string;
    authorized: boolean;
    expectedEnvironmentId: string;
    expectedProjectId: string;
    expectedDatabaseId: string;
    allowOlderSnapshot?: boolean;
    isIsolatedTest?: boolean;
  }): Promise<CloudRestoreResult> {
    if (!params.authorized) {
      return {
        ok: false,
        verified: false,
        restoredDir: null,
        manifest: null,
        restoredFiles: [],
        error: 'unauthorized_restore',
        reasons: ['explicit_admin_authorization_required'],
      };
    }
    const identity = this.getIdentity();
    if (!identity.cloudBackupBucket) {
      return {
        ok: false,
        verified: false,
        restoredDir: null,
        manifest: null,
        restoredFiles: [],
        error: 'cloud_backup_bucket_not_configured',
      };
    }
    const auth = await getAccessToken();
    if (!auth.token) {
      return {
        ok: false,
        verified: false,
        restoredDir: null,
        manifest: null,
        restoredFiles: [],
        error: auth.error || 'auth_unavailable',
      };
    }

    const bucket = identity.cloudBackupBucket;
    const apiBase = getGcsApiBase();
    const cleanPrefix = params.objectPrefix.replace(/^\/+|\/+$/g, '');
    if (!cleanPrefix || cleanPrefix.includes('..')) {
      return {
        ok: false,
        verified: false,
        restoredDir: null,
        manifest: null,
        restoredFiles: [],
        error: 'invalid_object_prefix',
      };
    }

    try {
      // 1. Download manifest.json from GCS
      const manifestUrl = `${apiBase}/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(
        `${cleanPrefix}/manifest.json`
      )}?alt=media`;
      const mRes = await fetch(manifestUrl, {
        headers: { Authorization: `Bearer ${auth.token}` },
        signal: AbortSignal.timeout(15_000),
      });
      if (!mRes.ok) {
        return {
          ok: false,
          verified: false,
          restoredDir: null,
          manifest: null,
          restoredFiles: [],
          error: `manifest_download_http_${mRes.status}`,
        };
      }
      const manifest = JSON.parse(await mRes.text()) as CloudBackupManifest;
      if (!manifest || !Array.isArray(manifest.files) || manifest.files.length === 0) {
        return {
          ok: false,
          verified: false,
          restoredDir: null,
          manifest: null,
          restoredFiles: [],
          error: 'invalid_remote_manifest',
        };
      }
      if (manifest.totalSha256) {
        const expectedTotal = computeManifestTotalSha256(manifest.files);
        if (expectedTotal !== manifest.totalSha256) {
          return {
            ok: false,
            verified: false,
            restoredDir: null,
            manifest,
            restoredFiles: [],
            error: 'manifest_total_checksum_mismatch',
          };
        }
      }

      // 2. Validate environment, project, and database compatibility BEFORE writing anything
      const compat = validateBackupTargetCompatibility({
        manifest,
        expectedEnvironmentId: params.expectedEnvironmentId,
        expectedProjectId: params.expectedProjectId,
        expectedDatabaseId: params.expectedDatabaseId,
        currentIdentity: identity,
      });
      if (!compat.ok) {
        return {
          ok: false,
          verified: false,
          restoredDir: null,
          manifest,
          restoredFiles: [],
          error: 'target_compatibility_rejected',
          reasons: compat.reasons,
        };
      }

      // 3. Download and verify SHA-256 of EVERY file into memory first
      const stagedFiles: { name: string; buf: Buffer }[] = [];
      for (const f of manifest.files) {
        const safeName = path.basename(f.name);
        const dlUrl = `${apiBase}/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(
          `${cleanPrefix}/${safeName}`
        )}?alt=media`;
        const fRes = await fetch(dlUrl, {
          headers: { Authorization: `Bearer ${auth.token}` },
          signal: AbortSignal.timeout(20_000),
        });
        if (!fRes.ok) {
          return {
            ok: false,
            verified: false,
            restoredDir: null,
            manifest,
            restoredFiles: [],
            error: `file_download_http_${fRes.status}:${safeName}`,
          };
        }
        const buf = Buffer.from(await fRes.arrayBuffer());
        if (buf.length !== f.bytes || sha256Buffer(buf) !== f.sha256) {
          return {
            ok: false,
            verified: false,
            restoredDir: null,
            manifest,
            restoredFiles: [],
            error: `checksum_mismatch:${safeName}`,
          };
        }
        if (safeName.endsWith('.json')) {
          JSON.parse(buf.toString('utf8'));
        }
        stagedFiles.push({ name: safeName, buf });
      }

      // 4. Refuse restoring an older snapshot over newer existing data unless explicitly allowed
      const resolvedTarget = path.resolve(params.targetDataDir);
      const existingPortalPath = path.join(resolvedTarget, 'portal-state.json');
      if (!params.allowOlderSnapshot && fs.existsSync(existingPortalPath)) {
        try {
          const existing = JSON.parse(fs.readFileSync(existingPortalPath, 'utf8')) as { savedAt?: number };
          if (typeof existing.savedAt === 'number' && existing.savedAt > manifest.createdAt) {
            return {
              ok: false,
              verified: false,
              restoredDir: null,
              manifest,
              restoredFiles: [],
              error: 'refused_older_snapshot_over_newer_state',
            };
          }
        } catch {
          // existing unreadable; proceed carefully
        }
      }

      // 5. Write atomically into target directory
      fs.mkdirSync(resolvedTarget, { recursive: true });
      const restoredFiles: string[] = [];
      for (const item of stagedFiles) {
        const dest = path.resolve(resolvedTarget, item.name);
        if (!dest.startsWith(resolvedTarget + path.sep)) {
          throw new Error(`unsafe_restore_path:${item.name}`);
        }
        const tmp = `${dest}.restore.tmp`;
        fs.writeFileSync(tmp, item.buf);
        fs.renameSync(tmp, dest);
        restoredFiles.push(item.name);
      }
      fs.writeFileSync(path.join(resolvedTarget, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

      if (params.isIsolatedTest) {
        this.lastCloudStatus = 'connected';
        this.lastCloudError = null;
        this.lastSuccessfulRestoreTestAt = Date.now();
        this.saveQueue();
      }
      return {
        ok: true,
        verified: true,
        restoredDir: resolvedTarget,
        manifest,
        restoredFiles,
      };
    } catch (err) {
      return {
        ok: false,
        verified: false,
        restoredDir: null,
        manifest: null,
        restoredFiles: [],
        error: err instanceof Error ? err.message : 'cloud_restore_error',
      };
    }
  }
}
