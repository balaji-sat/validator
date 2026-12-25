import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AppSettings,
  ProviderDomainRecord,
  RegisteredUsernameRecord,
  ReservedUsernameRecord,
} from '../src/types/api.ts';
import {
  DEFAULT_SETTINGS,
  SEED_PROVIDER_DOMAINS,
  SEED_RESERVED_USERNAMES,
} from './seedData.ts';

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : process.env.VERCEL === '1'
    ? path.join('/tmp', 'validify-data')
    : path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'validify.sqlite');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const db = new DatabaseSync(DB_PATH);

export function getDatabasePath(): string {
  return DB_PATH;
}

export function initDatabase(): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS validation_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      validation_type TEXT NOT NULL CHECK (validation_type IN ('email', 'username')),
      original_value TEXT NOT NULL,
      normalized_value TEXT NOT NULL,
      status TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT '',
      provider TEXT,
      availability TEXT,
      error_details TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_history_created_at ON validation_history (created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_history_type ON validation_history (validation_type);
    CREATE INDEX IF NOT EXISTS idx_history_status ON validation_history (status);
    CREATE INDEX IF NOT EXISTS idx_history_original ON validation_history (original_value);

    CREATE TABLE IF NOT EXISTS user_settings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      setting_key TEXT NOT NULL UNIQUE,
      setting_value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reserved_usernames (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      reason TEXT NOT NULL DEFAULT 'Reserved word',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS registered_usernames (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL,
      normalized_username TEXT NOT NULL UNIQUE,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS provider_domains (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      domain TEXT NOT NULL,
      category TEXT NOT NULL,
      provider_name TEXT NOT NULL,
      is_builtin INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      UNIQUE(domain, category)
    );

    CREATE INDEX IF NOT EXISTS idx_provider_domain ON provider_domains (domain);

    CREATE TABLE IF NOT EXISTS bulk_jobs (
      id TEXT PRIMARY KEY,
      validation_type TEXT NOT NULL CHECK (validation_type IN ('email', 'username')),
      source TEXT NOT NULL CHECK (source IN ('paste', 'csv')),
      file_name TEXT,
      total_entries INTEGER NOT NULL,
      valid_entries INTEGER NOT NULL,
      invalid_entries INTEGER NOT NULL,
      duplicate_entries INTEGER NOT NULL,
      empty_rows_skipped INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bulk_job_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_id TEXT NOT NULL,
      row_index INTEGER NOT NULL,
      original_value TEXT NOT NULL,
      normalized_value TEXT NOT NULL,
      validation_type TEXT NOT NULL,
      status TEXT NOT NULL,
      classification_status TEXT,
      categories_json TEXT NOT NULL DEFAULT '[]',
      provider_name TEXT,
      availability_status TEXT,
      is_duplicate INTEGER NOT NULL DEFAULT 0,
      duplicate_of_row INTEGER,
      errors_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      FOREIGN KEY (job_id) REFERENCES bulk_jobs (id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_bulk_items_job ON bulk_job_items (job_id, row_index);
  `);

  const now = new Date().toISOString();

  // Seed default settings without overwriting existing customizations
  const existingSettings = db
    .prepare('SELECT COUNT(*) as count FROM user_settings WHERE setting_key = ?')
    .get('app_settings') as { count: number } | undefined;

  if (!existingSettings || existingSettings.count === 0) {
    db.prepare(
      'INSERT INTO user_settings (setting_key, setting_value, updated_at) VALUES (?, ?, ?)'
    ).run('app_settings', JSON.stringify(DEFAULT_SETTINGS), now);
  }

  // Seed provider domains only when table is empty so deletions stick
  const providerCount = db
    .prepare('SELECT COUNT(*) as count FROM provider_domains')
    .get() as { count: number } | undefined;

  if (!providerCount || providerCount.count === 0) {
    const insertProvider = db.prepare(
      'INSERT OR IGNORE INTO provider_domains (domain, category, provider_name, is_builtin, updated_at) VALUES (?, ?, ?, 1, ?)'
    );
    db.exec('BEGIN');
    try {
      for (const entry of SEED_PROVIDER_DOMAINS) {
        insertProvider.run(
          entry.domain.toLowerCase(),
          entry.category,
          entry.providerName,
          now
        );
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  // Seed reserved usernames only when table is empty so deletions stick
  const reservedCount = db
    .prepare('SELECT COUNT(*) as count FROM reserved_usernames')
    .get() as { count: number } | undefined;

  if (!reservedCount || reservedCount.count === 0) {
    const insertReserved = db.prepare(
      'INSERT OR IGNORE INTO reserved_usernames (username, reason, created_at) VALUES (?, ?, ?)'
    );
    db.exec('BEGIN');
    try {
      for (const entry of SEED_RESERVED_USERNAMES) {
        insertReserved.run(entry.username.toLowerCase(), entry.reason, now);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
}

export function getSettings(): AppSettings {
  const row = db
    .prepare('SELECT setting_value FROM user_settings WHERE setting_key = ?')
    .get('app_settings') as { setting_value?: string } | undefined;

  if (!row || typeof row.setting_value !== 'string') {
    return structuredClone(DEFAULT_SETTINGS);
  }

  try {
    const parsed = JSON.parse(row.setting_value) as Partial<AppSettings>;
    return {
      general: { ...DEFAULT_SETTINGS.general, ...(parsed.general ?? {}) },
      email: { ...DEFAULT_SETTINGS.email, ...(parsed.email ?? {}) },
      username: { ...DEFAULT_SETTINGS.username, ...(parsed.username ?? {}) },
      history: { ...DEFAULT_SETTINGS.history, ...(parsed.history ?? {}) },
    };
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export function saveSettings(next: AppSettings): AppSettings {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO user_settings (setting_key, setting_value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = excluded.updated_at`
  ).run('app_settings', JSON.stringify(next), now);
  return next;
}

export function getAllProviderDomains(): ProviderDomainRecord[] {
  const rows = db
    .prepare(
      'SELECT id, domain, category, provider_name, is_builtin, updated_at FROM provider_domains ORDER BY category ASC, domain ASC'
    )
    .all();

  return rows.map((row) => ({
    id: Number(row.id),
    domain: String(row.domain),
    category: String(row.category),
    providerName: String(row.provider_name),
    isBuiltin: Number(row.is_builtin) === 1,
    updatedAt: String(row.updated_at),
  }));
}

export function getAllReservedUsernames(): ReservedUsernameRecord[] {
  const rows = db
    .prepare(
      'SELECT id, username, reason, created_at FROM reserved_usernames ORDER BY username ASC'
    )
    .all();

  return rows.map((row) => ({
    id: Number(row.id),
    username: String(row.username),
    reason: String(row.reason),
    createdAt: String(row.created_at),
  }));
}

export function getAllRegisteredUsernames(): RegisteredUsernameRecord[] {
  const rows = db
    .prepare(
      'SELECT id, username, normalized_username, note, created_at FROM registered_usernames ORDER BY created_at DESC'
    )
    .all();

  return rows.map((row) => ({
    id: Number(row.id),
    username: String(row.username),
    normalizedUsername: String(row.normalized_username),
    note: String(row.note),
    createdAt: String(row.created_at),
  }));
}

export function recordHistory(entry: {
  validationType: 'email' | 'username';
  originalValue: string;
  normalizedValue: string;
  status: string;
  category: string;
  provider: string | null;
  availability?: string | null;
  errorDetails?: string | null;
  createdAt: string;
}): number | undefined {
  const settings = getSettings();
  if (!settings.history.saveHistory) {
    return undefined;
  }

  const res = db
    .prepare(
      `INSERT INTO validation_history
        (validation_type, original_value, normalized_value, status, category, provider, availability, error_details, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      entry.validationType,
      entry.originalValue,
      entry.normalizedValue,
      entry.status,
      entry.category,
      entry.provider,
      entry.availability ?? null,
      entry.errorDetails ?? null,
      entry.createdAt
    );

  return Number(res.lastInsertRowid);
}

export function getDatabaseFileSizeBytes(): number {
  try {
    const stat = fs.statSync(DB_PATH);
    return stat.size;
  } catch {
    return 0;
  }
}
