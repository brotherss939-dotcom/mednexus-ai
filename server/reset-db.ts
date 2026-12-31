import { existsSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { openDatabase } from './db.ts';

if (existsSync('.env')) {
  try { process.loadEnvFile('.env'); } catch { /* ignore */ }
}
const dbPath = resolve(process.cwd(), process.env.DATABASE_PATH || './data/mednexus.db');
for (const suffix of ['', '-wal', '-shm']) {
  const file = dbPath + suffix;
  if (existsSync(file)) rmSync(file);
}
const db = openDatabase(dbPath);
const orgs = db.get<{ c: number }>('SELECT COUNT(*) AS c FROM organizations');
console.log(`Database reset and re-seeded at ${dbPath}. Organisations: ${orgs?.c ?? 0}.`);
db.close();
