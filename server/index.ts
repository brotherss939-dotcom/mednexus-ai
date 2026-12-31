import { existsSync } from 'node:fs';
import { openDatabase } from './db.ts';
import { resolveSessionSecret } from './auth.ts';
import { buildApp } from './app.ts';

if (existsSync('.env')) {
  try { process.loadEnvFile('.env'); } catch { console.warn('Could not load .env; continuing with process environment'); }
}

const port = Number(process.env.PORT || 8787);
const host = process.env.HOST || '0.0.0.0';
const db = openDatabase(process.env.DATABASE_PATH || './data/mednexus.db');
const sessionSecret = resolveSessionSecret();
if (!process.env.SESSION_SECRET) console.warn('SESSION_SECRET is not set. Using an ephemeral development secret; enterprise tokens will expire on restart.');

const app = await buildApp({
  db,
  sessionSecret,
  logger: true,
  serveStatic: process.env.SERVE_STATIC !== 'false',
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:3000,http://127.0.0.1:3000').split(',').map((s) => s.trim()),
});

const close = async () => {
  await app.close();
  db.close();
  process.exit(0);
};
process.on('SIGINT', close);
process.on('SIGTERM', close);

try {
  await app.listen({ port, host });
  app.log.info(`MEDNEXUS AI API ready on http://localhost:${port} (synthetic demo database: ${db.path})`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
