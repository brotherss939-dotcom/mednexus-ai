import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seedDatabase } from './seed.ts';

export interface AppDb {
  raw: DatabaseSync;
  path: string;
  all<T = Record<string, unknown>>(sql: string, ...params: unknown[]): T[];
  get<T = Record<string, unknown>>(sql: string, ...params: unknown[]): T | undefined;
  run(sql: string, ...params: unknown[]): { changes: number; lastInsertRowid: number };
  exec(sql: string): void;
  close(): void;
}

function migrationsDir(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(here, 'db', 'migrations'),
    join(here, 'migrations'),
    join(process.cwd(), 'server', 'db', 'migrations'),
    join(process.cwd(), 'dist-server', 'migrations'),
  ];
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error('Migration directory not found');
  return found;
}

export function openDatabase(
  dbPath = process.env.DATABASE_PATH || './data/mednexus.db',
  options: { seed?: boolean } = {},
): AppDb {
  if (dbPath !== ':memory:') {
    const abs = isAbsolute(dbPath) ? dbPath : resolve(process.cwd(), dbPath);
    mkdirSync(dirname(abs), { recursive: true });
    dbPath = abs;
  }
  const raw = new DatabaseSync(dbPath);
  raw.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') raw.exec('PRAGMA journal_mode = WAL;');

  const db: AppDb = {
    raw,
    path: dbPath,
    all<T>(sql: string, ...params: unknown[]) {
      return raw.prepare(sql).all(...(params as never[])) as T[];
    },
    get<T>(sql: string, ...params: unknown[]) {
      return raw.prepare(sql).get(...(params as never[])) as T | undefined;
    },
    run(sql: string, ...params: unknown[]) {
      const res = raw.prepare(sql).run(...(params as never[]));
      return { changes: Number(res.changes), lastInsertRowid: Number(res.lastInsertRowid) };
    },
    exec(sql: string) {
      raw.exec(sql);
    },
    close() {
      raw.close();
    },
  };

  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
  );`);
  const dir = migrationsDir();
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    const applied = db.get('SELECT name FROM schema_migrations WHERE name = ?', file);
    if (!applied) {
      db.exec(readFileSync(join(dir, file), 'utf8'));
      db.run('INSERT INTO schema_migrations (name) VALUES (?)', file);
    }
  }

  if (options.seed !== false) {
    const hasOrg = db.get<{ c: number }>('SELECT COUNT(*) AS c FROM organizations');
    if (!hasOrg || hasOrg.c === 0) seedDatabase(db);
  }
  return db;
}

const RESERVED = new Set(['__proto__', 'constructor', 'prototype']);

export function insertRow(db: AppDb, table: string, data: Record<string, unknown>): number {
  if (!/^[a-z_][a-z0-9_]*$/.test(table)) throw new Error('Invalid table');
  const keys = Object.keys(data).filter((k) => !RESERVED.has(k) && /^[a-z_][a-z0-9_]*$/.test(k));
  const cols = keys.join(', ');
  const marks = keys.map(() => '?').join(', ');
  return db.run(`INSERT INTO ${table} (${cols}) VALUES (${marks})`, ...keys.map((k) => data[k])).lastInsertRowid;
}

export function audit(
  db: AppDb,
  orgId: number,
  actor: string,
  action: string,
  entityType: string,
  entityId: string | number = '',
  detail = '',
  actorRole = 'demo',
): void {
  insertRow(db, 'audit_events', {
    org_id: orgId,
    actor,
    actor_role: actorRole,
    action,
    entity_type: entityType,
    entity_id: String(entityId),
    detail,
  });
}
