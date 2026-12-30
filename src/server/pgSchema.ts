/**
 * Idempotent PostgreSQL DDL schema for Eternal Realms permanent storage (Neon Free Postgres).
 * Preserves all existing IDs, ownership links, progression, payment history, and world state
 * with ZERO destructive migrations.
 */

export const PG_SCHEMA_VERSION = 1;

export const POSTGRES_TABLES = [
  'schema_migrations',
  'accounts',
  'account_aliases',
  'retired_accounts',
  'characters',
  'deleted_characters',
  'character_equip_uids',
  'world_loot_bags',
  'trade_history',
  'guilds',
  'guild_banks',
  'guild_scrims',
  'houses',
  'house_chests',
  'premium_entitlements',
  'applied_entitlement_keys',
  'premium_audit_log',
  'payment_orders',
  'payment_transactions',
  'processed_webhooks',
  'market_listings',
  'arena_ratings',
  'arena_matches',
  'player_progression_extras',
  'world_state_meta',
  'audit_log',
] as const;

export const PG_SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    applied_at BIGINT NOT NULL,
    description TEXT NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS accounts (
    account_id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    username TEXT NOT NULL,
    role TEXT NOT NULL,
    google_uid TEXT,
    character_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    legacy_account_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    legacy_google_uids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    payload JSONB NOT NULL,
    created_at BIGINT NOT NULL DEFAULT 0,
    updated_at BIGINT NOT NULL DEFAULT 0,
    row_version BIGINT NOT NULL DEFAULT 1
  );`,

  `CREATE INDEX IF NOT EXISTS idx_accounts_email ON accounts (LOWER(email));`,
  `CREATE INDEX IF NOT EXISTS idx_accounts_google_uid ON accounts (google_uid) WHERE google_uid IS NOT NULL;`,

  `CREATE TABLE IF NOT EXISTS account_aliases (
    old_account_id TEXT PRIMARY KEY,
    canonical_account_id TEXT NOT NULL,
    updated_at BIGINT NOT NULL DEFAULT 0
  );`,

  `CREATE TABLE IF NOT EXISTS retired_accounts (
    retired_account_id TEXT PRIMARY KEY,
    canonical_account_id TEXT NOT NULL,
    retired_at BIGINT NOT NULL,
    operation_id TEXT NOT NULL,
    payload JSONB NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS characters (
    character_id TEXT PRIMARY KEY,
    account_id TEXT,
    name TEXT NOT NULL,
    level INTEGER NOT NULL DEFAULT 1,
    xp BIGINT NOT NULL DEFAULT 0,
    gold BIGINT NOT NULL DEFAULT 0,
    bank_gold BIGINT NOT NULL DEFAULT 0,
    save_seq BIGINT NOT NULL DEFAULT 0,
    payload JSONB NOT NULL,
    meta_payload JSONB,
    updated_at BIGINT NOT NULL DEFAULT 0,
    row_version BIGINT NOT NULL DEFAULT 1
  );`,

  `CREATE INDEX IF NOT EXISTS idx_characters_account_id ON characters (account_id) WHERE account_id IS NOT NULL;`,
  `CREATE INDEX IF NOT EXISTS idx_characters_level_xp ON characters (level DESC, xp DESC);`,

  `CREATE TABLE IF NOT EXISTS deleted_characters (
    char_id TEXT PRIMARY KEY,
    account_id TEXT,
    deleted_at BIGINT NOT NULL,
    operation_id TEXT NOT NULL,
    payload JSONB NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS character_equip_uids (
    character_id TEXT PRIMARY KEY,
    payload JSONB NOT NULL,
    updated_at BIGINT NOT NULL DEFAULT 0
  );`,

  `CREATE TABLE IF NOT EXISTS world_loot_bags (
    bag_id TEXT PRIMARY KEY,
    floor INTEGER NOT NULL DEFAULT 0,
    expires_at BIGINT,
    payload JSONB NOT NULL,
    updated_at BIGINT NOT NULL DEFAULT 0
  );`,

  `CREATE TABLE IF NOT EXISTS trade_history (
    trade_key TEXT PRIMARY KEY,
    timestamp_ms BIGINT NOT NULL,
    payload JSONB NOT NULL
  );`,

  `CREATE INDEX IF NOT EXISTS idx_trade_history_ts ON trade_history (timestamp_ms DESC);`,

  `CREATE TABLE IF NOT EXISTS guilds (
    guild_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    tag TEXT NOT NULL,
    leader_char_id TEXT NOT NULL,
    updated_at BIGINT NOT NULL DEFAULT 0,
    payload JSONB NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS guild_banks (
    guild_id TEXT PRIMARY KEY,
    gold BIGINT NOT NULL DEFAULT 0,
    updated_at BIGINT NOT NULL DEFAULT 0,
    payload JSONB NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS guild_scrims (
    scrim_id TEXT PRIMARY KEY,
    guild_id TEXT NOT NULL,
    created_at BIGINT NOT NULL DEFAULT 0,
    payload JSONB NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS houses (
    house_id TEXT PRIMARY KEY,
    owner_account_id TEXT,
    owner_character_id TEXT,
    updated_at BIGINT NOT NULL DEFAULT 0,
    payload JSONB NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS house_chests (
    house_id TEXT PRIMARY KEY,
    updated_at BIGINT NOT NULL DEFAULT 0,
    payload JSONB NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS premium_entitlements (
    account_id TEXT PRIMARY KEY,
    active BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at_ms BIGINT NOT NULL DEFAULT 0,
    sync_version BIGINT NOT NULL DEFAULT 0,
    updated_at_ms BIGINT NOT NULL DEFAULT 0,
    payload JSONB NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS applied_entitlement_keys (
    idempotency_key TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    order_id TEXT,
    transaction_id TEXT,
    applied_at_ms BIGINT NOT NULL,
    payload JSONB NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS premium_audit_log (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    at_ms BIGINT NOT NULL,
    event TEXT NOT NULL,
    payload JSONB NOT NULL
  );`,

  `CREATE INDEX IF NOT EXISTS idx_premium_audit_at_ms ON premium_audit_log (at_ms DESC);`,

  `CREATE TABLE IF NOT EXISTS payment_orders (
    order_id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    status TEXT NOT NULL,
    provider TEXT NOT NULL,
    created_at_ms BIGINT NOT NULL,
    updated_at_ms BIGINT NOT NULL,
    payload JSONB NOT NULL
  );`,

  `CREATE INDEX IF NOT EXISTS idx_payment_orders_account ON payment_orders (account_id);`,
  `CREATE INDEX IF NOT EXISTS idx_payment_orders_status ON payment_orders (status);`,

  `CREATE TABLE IF NOT EXISTS payment_transactions (
    transaction_id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    account_id TEXT NOT NULL,
    external_tx_id TEXT,
    created_at_ms BIGINT NOT NULL,
    payload JSONB NOT NULL
  );`,

  `CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_tx_external_unique ON payment_transactions (external_tx_id) WHERE external_tx_id IS NOT NULL AND external_tx_id <> '';`,

  `CREATE TABLE IF NOT EXISTS processed_webhooks (
    external_tx_id TEXT PRIMARY KEY,
    processed_at BIGINT NOT NULL DEFAULT 0
  );`,

  `CREATE TABLE IF NOT EXISTS market_listings (
    listing_id TEXT PRIMARY KEY,
    seller_account_id TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at_ms BIGINT NOT NULL,
    payload JSONB NOT NULL
  );`,

  `CREATE INDEX IF NOT EXISTS idx_market_listings_status ON market_listings (status);`,

  `CREATE TABLE IF NOT EXISTS arena_ratings (
    account_id TEXT PRIMARY KEY,
    elo INTEGER NOT NULL DEFAULT 1000,
    wins INTEGER NOT NULL DEFAULT 0,
    payload JSONB NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS arena_matches (
    match_id TEXT PRIMARY KEY,
    day_key TEXT NOT NULL,
    played_at_ms BIGINT NOT NULL,
    payload JSONB NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS player_progression_extras (
    subject_key TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    updated_at BIGINT NOT NULL DEFAULT 0,
    payload JSONB NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS world_state_meta (
    meta_key TEXT PRIMARY KEY,
    updated_at BIGINT NOT NULL DEFAULT 0,
    payload JSONB NOT NULL
  );`,

  `CREATE TABLE IF NOT EXISTS audit_log (
    id TEXT PRIMARY KEY,
    timestamp_ms BIGINT NOT NULL,
    event TEXT NOT NULL,
    severity TEXT NOT NULL,
    payload JSONB NOT NULL
  );`,

  `CREATE INDEX IF NOT EXISTS idx_audit_log_ts ON audit_log (timestamp_ms DESC);`,
];
