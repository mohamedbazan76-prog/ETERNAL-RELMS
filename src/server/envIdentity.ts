import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export type EnvironmentId = 'dev' | 'shared' | 'production' | 'isolated-test';

export interface EnvironmentIdentity {
  environmentId: EnvironmentId;
  nodeEnv: string;
  runtimeService: string;
  runtimeRevision: string;
  appUrlHost: string;
  firebaseProjectId: string;
  firestoreDatabaseId: string;
  authDomain: string;
  expectedFirebaseProjectId: string | null;
  expectedFirestoreDatabaseId: string | null;
  dataDirIsCustom: boolean;
  cloudBackupBucket: string | null;
  cloudBackupPrefix: string;
  mismatchWarnings: string[];
}

function readFirebaseAppletConfig(): {
  projectId: string;
  firestoreDatabaseId: string;
  authDomain: string;
} {
  try {
    const cfgPath = path.resolve(__dirname, '../../firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
        authDomain?: string;
      };
      return {
        projectId: typeof parsed.projectId === 'string' && parsed.projectId.trim() ? parsed.projectId.trim() : 'unknown',
        firestoreDatabaseId:
          typeof parsed.firestoreDatabaseId === 'string' && parsed.firestoreDatabaseId.trim()
            ? parsed.firestoreDatabaseId.trim()
            : 'unknown',
        authDomain:
          typeof parsed.authDomain === 'string' && parsed.authDomain.trim() ? parsed.authDomain.trim() : 'unknown',
      };
    }
  } catch {
    // ignore read/parse failure; handled via mismatchWarnings
  }
  return { projectId: 'unknown', firestoreDatabaseId: 'unknown', authDomain: 'unknown' };
}

function parseUrlHost(raw: string | undefined): string {
  if (!raw || !raw.trim()) return '';
  try {
    return new URL(raw.trim()).hostname.toLowerCase();
  } catch {
    return '';
  }
}

export function resolveEnvironmentId(): EnvironmentId {
  const explicit = (process.env.ER_ENVIRONMENT_ID || '').trim().toLowerCase();
  if (explicit === 'dev' || explicit === 'shared' || explicit === 'production' || explicit === 'isolated-test') {
    return explicit;
  }
  const appHost = parseUrlHost(process.env.APP_URL);
  const kService = (process.env.K_SERVICE || '').trim().toLowerCase();
  if (kService.includes('ais-pre') || appHost.startsWith('ais-pre-')) {
    return 'shared';
  }
  if (kService.includes('ais-dev') || appHost.startsWith('ais-dev-')) {
    return 'dev';
  }
  if (process.env.NODE_ENV === 'test') {
    return 'isolated-test';
  }
  if (process.env.NODE_ENV === 'production') {
    return 'production';
  }
  return 'dev';
}

export function getEnvironmentIdentity(): EnvironmentIdentity {
  const fb = readFirebaseAppletConfig();
  const environmentId = resolveEnvironmentId();
  const expectedProject = (process.env.ER_EXPECTED_FIREBASE_PROJECT_ID || '').trim() || null;
  const expectedDb = (process.env.ER_EXPECTED_FIRESTORE_DB_ID || '').trim() || null;
  const appUrlHost = parseUrlHost(process.env.APP_URL);
  const rawBucket = (process.env.ER_GCS_BACKUP_BUCKET || '').trim();
  const cloudBackupBucket = rawBucket && /^[a-z0-9][a-z0-9._-]{1,220}[a-z0-9]$/.test(rawBucket) ? rawBucket : null;
  const basePrefix = (process.env.ER_GCS_BACKUP_PREFIX || 'eternal-realms-backups')
    .replace(/[^a-zA-Z0-9/_-]/g, '')
    .replace(/^\/+|\/+$/g, '') || 'eternal-realms-backups';
  const cloudBackupPrefix = `${basePrefix}/${environmentId}`;

  const mismatchWarnings: string[] = [];
  if (fb.projectId === 'unknown' || fb.projectId === 'remixed-project-id') {
    mismatchWarnings.push('firebase_project_id_missing_or_placeholder');
  }
  if (fb.firestoreDatabaseId === 'unknown' || fb.firestoreDatabaseId === 'remixed-firestore-database-id') {
    mismatchWarnings.push('firestore_database_id_missing_or_placeholder');
  }
  if (expectedProject && fb.projectId !== expectedProject) {
    mismatchWarnings.push(`firebase_project_mismatch:expected=${expectedProject}:actual=${fb.projectId}`);
  }
  if (expectedDb && fb.firestoreDatabaseId !== expectedDb) {
    mismatchWarnings.push(`firestore_database_mismatch:expected=${expectedDb}:actual=${fb.firestoreDatabaseId}`);
  }
  if (appUrlHost.startsWith('ais-pre-') && environmentId !== 'shared') {
    mismatchWarnings.push(`environment_mismatch:host_is_shared_but_env_is_${environmentId}`);
  }
  if (appUrlHost.startsWith('ais-dev-') && environmentId !== 'dev') {
    mismatchWarnings.push(`environment_mismatch:host_is_dev_but_env_is_${environmentId}`);
  }

  return {
    environmentId,
    nodeEnv: process.env.NODE_ENV || 'development',
    runtimeService: (process.env.K_SERVICE || 'local').slice(0, 64),
    runtimeRevision: (process.env.K_REVISION || 'dev').slice(0, 64),
    appUrlHost: appUrlHost || 'localhost',
    firebaseProjectId: fb.projectId,
    firestoreDatabaseId: fb.firestoreDatabaseId,
    authDomain: fb.authDomain,
    expectedFirebaseProjectId: expectedProject,
    expectedFirestoreDatabaseId: expectedDb,
    dataDirIsCustom: Boolean(process.env.ER_DATA_DIR && process.env.ER_DATA_DIR.trim()),
    cloudBackupBucket,
    cloudBackupPrefix,
    mismatchWarnings,
  };
}

export interface RestoreTargetCheck {
  ok: boolean;
  reasons: string[];
}

export function validateBackupTargetCompatibility(params: {
  manifest: {
    environmentId?: string;
    firebaseProjectId?: string;
    firestoreDatabaseId?: string;
  };
  expectedEnvironmentId?: string;
  expectedProjectId?: string;
  expectedDatabaseId?: string;
  currentIdentity?: EnvironmentIdentity;
}): RestoreTargetCheck {
  const current = params.currentIdentity || getEnvironmentIdentity();
  const reasons: string[] = [];
  const manifestEnv = (params.manifest.environmentId || '').trim();
  const manifestProj = (params.manifest.firebaseProjectId || '').trim();
  const manifestDb = (params.manifest.firestoreDatabaseId || '').trim();

  if (manifestProj && manifestProj !== current.firebaseProjectId) {
    reasons.push(`project_mismatch:manifest=${manifestProj}:target=${current.firebaseProjectId}`);
  }
  if (manifestDb && manifestDb !== current.firestoreDatabaseId) {
    reasons.push(`database_mismatch:manifest=${manifestDb}:target=${current.firestoreDatabaseId}`);
  }
  if (manifestEnv && manifestEnv !== current.environmentId) {
    reasons.push(`environment_mismatch:manifest=${manifestEnv}:target=${current.environmentId}`);
  }
  if (!manifestEnv) {
    reasons.push('manifest_missing_environment_id');
  }
  if (params.expectedEnvironmentId && params.expectedEnvironmentId !== current.environmentId) {
    reasons.push(`caller_expected_environment_mismatch:expected=${params.expectedEnvironmentId}:target=${current.environmentId}`);
  }
  if (params.expectedProjectId && params.expectedProjectId !== current.firebaseProjectId) {
    reasons.push(`caller_expected_project_mismatch:expected=${params.expectedProjectId}:target=${current.firebaseProjectId}`);
  }
  if (params.expectedDatabaseId && params.expectedDatabaseId !== current.firestoreDatabaseId) {
    reasons.push(`caller_expected_database_mismatch:expected=${params.expectedDatabaseId}:target=${current.firestoreDatabaseId}`);
  }

  return { ok: reasons.length === 0, reasons };
}
