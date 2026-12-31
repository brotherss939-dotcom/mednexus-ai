import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AppDb } from './db.ts';
import { audit, insertRow } from './db.ts';
import { AgentError, decideAgentRun, runAgent } from './agents.ts';
import { signToken, verifyPassword, verifyToken, type Role, type SessionPayload } from './auth.ts';
import { buildForecasts } from './forecast.ts';
import { generateDraft } from './drafts.ts';
import { buildFhirBundle, buildHl7Siu } from './interop.ts';
import { getAnalytics, getBootstrap } from './data.ts';

export interface AppOptions {
  db: AppDb;
  sessionSecret: string;
  logger?: boolean;
  serveStatic?: boolean;
  distDir?: string;
  corsOrigins?: string[];
}

class HttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const bad = (message: string) => new HttpError(400, 'validation_error', message);
const needStr = (v: unknown, name: string, min = 1, max = 200): string => {
  if (typeof v !== 'string') throw bad(`${name} must be a string`);
  const s = v.trim();
  if (s.length < min || s.length > max) throw bad(`${name} must contain ${min} to ${max} characters`);
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(s)) throw bad(`${name} contains control characters`);
  return s;
};
const optStr = (v: unknown, name: string, max = 300, fallback = ''): string => (v === undefined || v === null ? fallback : needStr(v, name, 0, max));
const needInt = (v: unknown, name: string): number => {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isInteger(n)) throw bad(`${name} must be an integer`);
  return n;
};
const needEnum = <T extends string>(v: unknown, name: string, allowed: readonly T[]): T => {
  if (typeof v !== 'string' || !allowed.includes(v as T)) throw bad(`${name} must be one of: ${allowed.join(', ')}`);
  return v as T;
};
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const needDate = (v: unknown, name: string): string => {
  if (typeof v !== 'string' || !DATE_RE.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`))) throw bad(`${name} must be a valid YYYY-MM-DD date`);
  return v;
};
const needTime = (v: unknown, name: string): string => {
  if (typeof v !== 'string' || !TIME_RE.test(v)) throw bad(`${name} must be a valid HH:MM time`);
  return v;
};
const todayStr = () => new Date().toISOString().slice(0, 10);
const prefixSynthetic = (name: string) => (name.startsWith('[SYNTHETIC DEMO]') ? name : `[SYNTHETIC DEMO] ${name}`);
const parseBody = (body: unknown): Record<string, unknown> => {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw bad('Request body must be a JSON object');
  return body as Record<string, unknown>;
};

const APPT_TYPES = ['consultation', 'follow_up', 'screening', 'procedure'] as const;
const COUNTRY_SETTINGS: Record<string, { currency: string; timezone: string }> = {
  AE: { currency: 'AED', timezone: 'Asia/Dubai' },
  SA: { currency: 'SAR', timezone: 'Asia/Riyadh' },
  QA: { currency: 'QAR', timezone: 'Asia/Qatar' },
  BH: { currency: 'BHD', timezone: 'Asia/Bahrain' },
  OM: { currency: 'OMR', timezone: 'Asia/Muscat' },
  KW: { currency: 'KWD', timezone: 'Asia/Kuwait' },
};

function csvCell(v: string | number): string {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function toCsv(rows: Array<Array<string | number>>): string {
  return '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export async function buildApp(opts: AppOptions) {
  const { db, sessionSecret } = opts;
  const app = Fastify({ logger: opts.logger ?? false, bodyLimit: 262144, trustProxy: true });

  const allowedOrigins = (opts.corsOrigins ?? (process.env.CORS_ORIGIN || 'http://localhost:3000,http://127.0.0.1:3000').split(',')).map((s) => s.trim()).filter(Boolean);
  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      return cb(null, false);
    },
    methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:', 'blob:'],
        fontSrc: ["'self'", 'data:'], connectSrc: ["'self'"], objectSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'self'"], formAction: ["'self'"],
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'same-origin' },
  });
  await app.register(rateLimit, {
    global: true, max: 300, timeWindow: '1 minute',
    errorResponseBuilder: () => ({ statusCode: 429, error: 'rate_limited', message: 'Too many requests. Try again shortly.' }),
  });

  const publicOrgId = () => {
    const slug = process.env.DEMO_ORG_SLUG || 'mednexus-demo';
    const row = db.get<{ id: number }>('SELECT id FROM organizations WHERE slug = ?', slug);
    if (!row) throw new Error('Public demo organisation is missing');
    return row.id;
  };

  const auth = (req: FastifyRequest, reply: FastifyReply, roles?: Role[]): SessionPayload | null => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const session = token ? verifyToken(token, sessionSecret) : null;
    if (!session) {
      reply.code(401).send({ error: 'unauthorized', message: 'A valid enterprise bearer token is required.' });
      return null;
    }
    if (roles && !roles.includes(session.role)) {
      reply.code(403).send({ error: 'forbidden', message: `This action requires one of these roles: ${roles.join(', ')}.` });
      return null;
    }
    return session;
  };

  // ---------------- Health & docs ----------------
  app.get('/api/health', async () => ({ status: 'ok', service: 'mednexus-ai', version: '1.0.0', demoOrgId: publicOrgId(), mode: process.env.NODE_ENV || 'development' }));

  // ---------------- Public synthetic demo ----------------
  app.get('/api/public/bootstrap', async () => getBootstrap(db, publicOrgId()));
  app.get('/api/public/forecast', async () => buildForecasts(db, publicOrgId(), 7));

  app.post('/api/public/appointments', async (req, reply) => {
    const orgId = publicOrgId();
    const b = parseBody(req.body);
    const department = needStr(b.department, 'department', 2, 80);
    const dept = db.get<{ id: number; hospital_id: number; name_ar: string }>('SELECT id, hospital_id, name_ar FROM departments WHERE org_id = ? AND name_en = ?', orgId, department);
    if (!dept) throw bad('department is not in the synthetic demonstration directory');
    const date = needDate(b.date, 'date');
    if (date < todayStr()) throw bad('date cannot be in the past');
    const time = needTime(b.time, 'time');
    const type = needEnum(b.type ?? 'consultation', 'type', APPT_TYPES);
    const locale = needEnum(b.locale ?? 'en', 'locale', ['en', 'ar'] as const);
    const patientName = prefixSynthetic(needStr(b.patientName ?? 'Synthetic Portal Request', 'patientName', 2, 80));
    const conflict = db.get<{ id: number }>(
      `SELECT id FROM appointments WHERE org_id = ? AND hospital_id = ? AND appointment_date = ? AND appointment_time = ? AND status IN ('requested','confirmed')`,
      orgId, dept.hospital_id, date, time,
    );
    if (conflict) throw new HttpError(409, 'slot_conflict', 'This synthetic slot is already held by another request. Choose a different date or time.');
    const id = insertRow(db, 'appointments', {
      org_id: orgId, hospital_id: dept.hospital_id, patient_name: patientName, mrn: '', department, department_ar: dept.name_ar,
      appointment_date: date, appointment_time: time, type, channel: 'demo_portal', status: 'requested', locale,
      notes: 'Submitted through the public synthetic demo portal. Not a real booking.',
    });
    audit(db, orgId, 'Public demo visitor', 'appointment_requested', 'appointment', id, `${department} on ${date} ${time}`);
    const appointment = db.get('SELECT * FROM appointments WHERE id = ?', id);
    return reply.code(201).send({ appointment });
  });

  app.patch('/api/public/appointments/:id', async (req) => {
    const orgId = publicOrgId();
    const id = needInt((req.params as { id: string }).id, 'id');
    const appt = db.get<{ id: number; hospital_id: number; appointment_date: string; appointment_time: string; status: string }>('SELECT * FROM appointments WHERE id = ? AND org_id = ?', id, orgId);
    if (!appt) throw new HttpError(404, 'not_found', 'Appointment not found');
    const b = parseBody(req.body);
    const status = b.status !== undefined ? needEnum(b.status, 'status', ['requested', 'confirmed', 'completed', 'cancelled'] as const) : appt.status;
    const date = b.date !== undefined ? needDate(b.date, 'date') : appt.appointment_date;
    const time = b.time !== undefined ? needTime(b.time, 'time') : appt.appointment_time;
    if (['requested', 'confirmed'].includes(status)) {
      const conflict = db.get<{ id: number }>(
        `SELECT id FROM appointments WHERE org_id = ? AND hospital_id = ? AND appointment_date = ? AND appointment_time = ? AND id != ? AND status IN ('requested','confirmed')`,
        orgId, appt.hospital_id, date, time, id,
      );
      if (conflict) throw new HttpError(409, 'slot_conflict', 'This synthetic slot is already held. Choose a different date or time.');
    }
    db.run(`UPDATE appointments SET status = ?, appointment_date = ?, appointment_time = ?, updated_at = datetime('now') WHERE id = ? AND org_id = ?`, status, date, time, id, orgId);
    audit(db, orgId, 'Public demo visitor', 'appointment_updated', 'appointment', id, `status=${status}${b.date ? `, date=${date}` : ''}${b.time ? `, time=${time}` : ''}`);
    return { appointment: db.get('SELECT * FROM appointments WHERE id = ?', id) };
  });

  app.post('/api/public/appointments/:id/reminder', async (req, reply) => {
    const orgId = publicOrgId();
    const id = needInt((req.params as { id: string }).id, 'id');
    const appt = db.get<{ id: number; hospital_id: number; patient_name: string; department: string; department_ar: string; appointment_date: string; appointment_time: string; locale: string }>('SELECT * FROM appointments WHERE id = ? AND org_id = ?', id, orgId);
    if (!appt) throw new HttpError(404, 'not_found', 'Appointment not found');
    const b = parseBody(req.body ?? {});
    const channel = needEnum(b.channel ?? 'sms', 'channel', ['sms', 'email', 'whatsapp_preview'] as const);
    const language = needEnum(b.language ?? appt.locale, 'language', ['en', 'ar'] as const);
    const tpl = db.get<{ body_en: string; body_ar: string }>(`SELECT body_en, body_ar FROM templates WHERE org_id = ? AND template_key = 'appointment_reminder'`, orgId);
    const hospital = db.get<{ name_en: string; name_ar: string }>('SELECT name_en, name_ar FROM hospitals WHERE id = ?', appt.hospital_id);
    const ar = language === 'ar';
    const message = ((ar ? tpl?.body_ar : tpl?.body_en) ?? 'Reminder: {ref}')
      .replace(/\{patient\}/g, appt.patient_name)
      .replace(/\{department\}/g, ar ? appt.department_ar || appt.department : appt.department)
      .replace(/\{hospital\}/g, (ar ? hospital?.name_ar : hospital?.name_en) ?? 'Demo hospital')
      .replace(/\{date\}/g, appt.appointment_date)
      .replace(/\{time\}/g, appt.appointment_time)
      .replace(/\{ref\}/g, `SYN-APT-${appt.id}`);
    const rid = insertRow(db, 'reminders', {
      org_id: orgId, appointment_id: appt.id, channel, language, template_key: 'appointment_reminder', audience: 'patient', status: 'outbox_preview', message,
    });
    audit(db, orgId, 'Public demo visitor', 'reminder_preview_created', 'reminder', rid, `Appointment #${appt.id}; channel=${channel}; not sent`);
    return reply.code(201).send({ reminder: db.get('SELECT * FROM reminders WHERE id = ?', rid), note: 'Outbox preview only. No SMS or email provider is connected.' });
  });

  app.post('/api/public/enquiries', async (req, reply) => {
    const orgId = publicOrgId();
    const b = parseBody(req.body);
    const patientName = prefixSynthetic(needStr(b.patientName, 'patientName', 2, 80));
    const subject = needStr(b.subject, 'subject', 2, 120);
    const message = needStr(b.message, 'message', 5, 2000);
    const language = needEnum(b.language ?? 'en', 'language', ['en', 'ar'] as const);
    const email = optStr(b.email, 'email', 120);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('email must be a valid address');
    const phone = optStr(b.phone, 'phone', 40);
    const escalate = /\b(human|manager|complaint|urgent)\b/i.test(message) || /بشري|موظف|شكوى|عاجل/.test(message);
    const id = insertRow(db, 'enquiries', {
      org_id: orgId, patient_name: patientName, phone, email, subject, message, language, status: escalate ? 'escalated' : 'new',
      assigned_to: escalate ? 'Human coordinator queue' : '',
    });
    audit(db, orgId, 'Public demo visitor', 'enquiry_created', 'enquiry', id, escalate ? 'Auto-flagged for human escalation by keyword' : 'New enquiry');
    return reply.code(201).send({ enquiry: db.get('SELECT * FROM enquiries WHERE id = ?', id) });
  });

  app.patch('/api/public/enquiries/:id', async (req) => {
    const orgId = publicOrgId();
    const id = needInt((req.params as { id: string }).id, 'id');
    const enq = db.get<{ id: number }>('SELECT id FROM enquiries WHERE id = ? AND org_id = ?', id, orgId);
    if (!enq) throw new HttpError(404, 'not_found', 'Enquiry not found');
    const b = parseBody(req.body);
    const status = needEnum(b.status, 'status', ['new', 'in_progress', 'escalated', 'resolved'] as const);
    const assignedTo = optStr(b.assigned_to, 'assigned_to', 80);
    db.run(`UPDATE enquiries SET status = ?, assigned_to = CASE WHEN ? != '' THEN ? ELSE assigned_to END, updated_at = datetime('now') WHERE id = ? AND org_id = ?`, status, assignedTo, assignedTo, id, orgId);
    audit(db, orgId, 'Public demo visitor', 'enquiry_updated', 'enquiry', id, `status=${status}`);
    return { enquiry: db.get('SELECT * FROM enquiries WHERE id = ?', id) };
  });

  app.post('/api/public/tasks', async (req, reply) => {
    const orgId = publicOrgId();
    const b = parseBody(req.body);
    const titleEn = needStr(b.title_en, 'title_en', 3, 140);
    const titleAr = typeof b.title_ar === 'string' && b.title_ar.trim() ? needStr(b.title_ar, 'title_ar', 3, 140) : titleEn;
    const department = needStr(b.department ?? 'Administration', 'department', 2, 80);
    const priority = needEnum(b.priority ?? 'medium', 'priority', ['low', 'medium', 'high'] as const);
    const dueDate = needDate(b.due_date, 'due_date');
    const assignee = optStr(b.assignee, 'assignee', 80);
    const hospital = db.get<{ id: number }>('SELECT id FROM hospitals WHERE org_id = ? ORDER BY id LIMIT 1', orgId);
    if (!hospital) throw new HttpError(409, 'missing_hospital', 'No hospital exists in this organisation');
    const id = insertRow(db, 'tasks', {
      org_id: orgId, hospital_id: hospital.id, department, title_en: titleEn, title_ar: titleAr, category: 'administrative', priority, status: 'open', assignee, due_date: dueDate,
    });
    audit(db, orgId, 'Public demo visitor', 'task_created', 'task', id, titleEn);
    return reply.code(201).send({ task: db.get('SELECT * FROM tasks WHERE id = ?', id) });
  });

  app.patch('/api/public/tasks/:id', async (req) => {
    const orgId = publicOrgId();
    const id = needInt((req.params as { id: string }).id, 'id');
    const task = db.get('SELECT id FROM tasks WHERE id = ? AND org_id = ?', id, orgId);
    if (!task) throw new HttpError(404, 'not_found', 'Task not found');
    const b = parseBody(req.body);
    const sets: string[] = [];
    const params: unknown[] = [];
    if (b.status !== undefined) { sets.push('status = ?'); params.push(needEnum(b.status, 'status', ['open', 'in_progress', 'done'] as const)); }
    if (b.priority !== undefined) { sets.push('priority = ?'); params.push(needEnum(b.priority, 'priority', ['low', 'medium', 'high'] as const)); }
    if (b.assignee !== undefined) { sets.push('assignee = ?'); params.push(needStr(b.assignee, 'assignee', 1, 80)); }
    if (!sets.length) throw bad('No supported field was supplied');
    sets.push(`updated_at = datetime('now')`);
    db.run(`UPDATE tasks SET ${sets.join(', ')} WHERE id = ? AND org_id = ?`, ...params, id, orgId);
    audit(db, orgId, 'Public demo visitor', 'task_updated', 'task', id, sets.join(', '));
    return { task: db.get('SELECT * FROM tasks WHERE id = ?', id) };
  });

  // ---------------- Scribe ----------------
  app.post('/api/public/notes/draft', async (req, reply) => {
    const orgId = publicOrgId();
    const b = parseBody(req.body);
    const kind = needEnum(b.kind ?? 'soap', 'kind', ['soap', 'discharge'] as const);
    const title = needStr(b.title, 'title', 3, 120);
    const transcript = needStr(b.transcript, 'transcript', 30, 5000);
    const encounterRef = optStr(b.encounterRef, 'encounterRef', 60, `ENC-SYN-${Date.now()}`);
    const draft = generateDraft(kind, transcript);
    const noteId = insertRow(db, 'notes', {
      org_id: orgId, patient_id: null, kind, title, encounter_ref: encounterRef, status: 'draft', current_version: 1, created_by: 'Scribe (public demo)',
    });
    insertRow(db, 'note_versions', {
      org_id: orgId, note_id: noteId, version: 1, content_json: JSON.stringify(draft.content), change_reason: 'draft_generated', created_by: 'deterministic_draft_engine',
    });
    audit(db, orgId, 'Public demo visitor', 'scribe_draft_generated', 'note', noteId, `${kind} draft from ${draft.sourceSentences} synthetic transcript sentence(s)`);
    return reply.code(201).send({ noteId, note: db.get('SELECT * FROM notes WHERE id = ?', noteId) });
  });

  app.patch('/api/public/notes/:id', async (req) => {
    const orgId = publicOrgId();
    const id = needInt((req.params as { id: string }).id, 'id');
    const note = db.get<{ id: number; status: string; current_version: number }>('SELECT * FROM notes WHERE id = ? AND org_id = ?', id, orgId);
    if (!note) throw new HttpError(404, 'not_found', 'Note not found');
    const b = parseBody(req.body);
    const actor = optStr(b.actor, 'actor', 80, 'Demo Clinician Reviewer');
    let changed = false;
    if (b.content !== undefined) {
      if (!b.content || typeof b.content !== 'object' || Array.isArray(b.content)) throw bad('content must be an object of text fields');
      const obj = b.content as Record<string, unknown>;
      const keys = Object.keys(obj);
      if (keys.length === 0 || keys.length > 15) throw bad('content must have 1 to 15 fields');
      const clean: Record<string, string> = {};
      for (const k of keys) {
        if (!/^[a-z][a-z0-9_]{0,30}$/i.test(k)) throw bad(`Invalid content field: ${k}`);
        if (typeof obj[k] !== 'string') throw bad(`content.${k} must be a string`);
        if ((obj[k] as string).length > 5000) throw bad(`content.${k} is too long`);
        clean[k] = obj[k] as string;
      }
      const latest = db.get<{ content_json: string }>('SELECT content_json FROM note_versions WHERE note_id = ? AND org_id = ? ORDER BY version DESC LIMIT 1', id, orgId);
      if (!latest || JSON.stringify(JSON.parse(latest.content_json)) !== JSON.stringify(clean)) {
        const nextVersion = (db.get<{ v: number | null }>('SELECT MAX(version) AS v FROM note_versions WHERE note_id = ?', id)?.v ?? note.current_version) + 1;
        insertRow(db, 'note_versions', {
          org_id: orgId, note_id: id, version: nextVersion, content_json: JSON.stringify(clean),
          change_reason: optStr(b.changeReason, 'changeReason', 140, 'clinician_edit'), created_by: actor,
        });
        db.run(`UPDATE notes SET current_version = ?, status = 'in_review', approved_by = NULL, approved_at = NULL, updated_at = datetime('now') WHERE id = ? AND org_id = ?`, nextVersion, id, orgId);
        changed = true;
        audit(db, orgId, actor, 'scribe_note_edited', 'note', id, `version ${nextVersion} created; approval reset`);
      }
    }
    if (b.approve === true) {
      db.run(`UPDATE notes SET status = 'approved', approved_by = ?, approved_at = datetime('now'), updated_at = datetime('now') WHERE id = ? AND org_id = ?`, actor, id, orgId);
      audit(db, orgId, actor, 'scribe_note_approved', 'note', id, 'Synthetic demonstration draft approved by a demo reviewer');
    }
    if (b.content === undefined && b.approve !== true) throw bad('Supply content to save an edit or approve=true to approve the draft');
    const updated = db.get('SELECT * FROM notes WHERE id = ?', id);
    audit(db, orgId, actor, 'scribe_note_updated', 'note', id, changed ? 'content_saved' : 'approval_changed');
    return { note: updated };
  });

  // ---------------- Agents ----------------
  app.post('/api/public/agents/:key/toggle', async (req) => {
    const orgId = publicOrgId();
    const key = needStr((req.params as { key: string }).key, 'key', 2, 40);
    const agent = db.get<{ id: number }>('SELECT id FROM agents WHERE org_id = ? AND agent_key = ?', orgId, key);
    if (!agent) throw new HttpError(404, 'not_found', 'Agent not found');
    const b = parseBody(req.body);
    if (typeof b.enabled !== 'boolean') throw bad('enabled must be a boolean');
    db.run('UPDATE agents SET enabled = ? WHERE id = ? AND org_id = ?', b.enabled ? 1 : 0, agent.id, orgId);
    audit(db, orgId, 'Public demo visitor', b.enabled ? 'agent_enabled' : 'agent_disabled', 'agent', agent.id, key);
    return { enabled: b.enabled };
  });

  app.post('/api/public/agents/:key/run', async (req, reply) => {
    const orgId = publicOrgId();
    const key = needStr((req.params as { key: string }).key, 'key', 2, 40);
    const b = parseBody(req.body ?? {});
    const run = runAgent(db, orgId, key, b.input ?? {}, b.actor as string | undefined);
    return reply.code(run.status === 'failed' ? 200 : 201).send({ run });
  });

  app.post('/api/public/agent-runs/:id/decision', async (req) => {
    const orgId = publicOrgId();
    const id = needInt((req.params as { id: string }).id, 'id');
    const b = parseBody(req.body);
    const run = decideAgentRun(db, orgId, id, b.decision, b.actor as string | undefined);
    return { run };
  });

  // ---------------- Regulatory ----------------
  app.patch('/api/public/regulatory/:country', async (req) => {
    const orgId = publicOrgId();
    const country = needStr((req.params as { country: string }).country, 'country', 2, 2).toUpperCase();
    const profile = db.get<{ id: number }>('SELECT id FROM regulatory_profiles WHERE org_id = ? AND country_code = ?', orgId, country);
    if (!profile) throw new HttpError(404, 'not_found', 'Regulatory workspace not found');
    const b = parseBody(req.body);
    const sets: string[] = [];
    const params: unknown[] = [];
    const fields: Array<[string, string, number]> = [
      ['intended_use', 'intended_use', 4000], ['classification', 'classification', 2000], ['local_representative', 'local_representative', 1000],
      ['open_questions', 'open_questions', 4000], ['consultant_name', 'consultant_name', 120], ['consultant_notes', 'consultant_notes', 4000], ['data_location', 'data_location', 300],
    ];
    for (const [key, col, max] of fields) {
      if (b[key] !== undefined) { sets.push(`${col} = ?`); params.push(optStr(b[key], key, max)); }
    }
    if (b.status !== undefined) { sets.push('status = ?'); params.push(needEnum(b.status, 'status', ['assessment', 'evidence_required', 'consultant_review', 'ready_to_submit'] as const)); }
    if (!sets.length) throw bad('No supported field was supplied');
    sets.push(`updated_at = datetime('now')`);
    db.run(`UPDATE regulatory_profiles SET ${sets.join(', ')} WHERE id = ? AND org_id = ?`, ...params, profile.id, orgId);
    audit(db, orgId, 'Public demo visitor', 'regulatory_profile_updated', 'regulatory_profile', profile.id, `${country}: ${sets.filter((s) => !s.startsWith('updated_at')).join(', ')}`);
    return { profile: db.get('SELECT * FROM regulatory_profiles WHERE id = ?', profile.id) };
  });

  app.patch('/api/public/regulatory/:country/items/:id', async (req) => {
    const orgId = publicOrgId();
    const country = needStr((req.params as { country: string }).country, 'country', 2, 2).toUpperCase();
    const id = needInt((req.params as { id: string }).id, 'id');
    const item = db.get<{ id: number; status: string }>('SELECT id, status FROM regulatory_items WHERE id = ? AND org_id = ? AND country_code = ?', id, orgId, country);
    if (!item) throw new HttpError(404, 'not_found', 'Regulatory checklist item not found');
    const b = parseBody(req.body);
    const status = needEnum(b.status, 'status', ['pending', 'in_review', 'complete', 'not_applicable'] as const);
    if (status === 'complete') {
      const verified = db.get<{ c: number }>('SELECT COUNT(*) AS c FROM regulatory_evidence WHERE org_id = ? AND item_id = ? AND verified = 1', orgId, id)?.c ?? 0;
      if (verified === 0) throw new HttpError(409, 'verified_evidence_required', 'A checklist item cannot be marked complete without at least one verified evidence record.');
    }
    db.run('UPDATE regulatory_items SET status = ? WHERE id = ? AND org_id = ?', status, id, orgId);
    audit(db, orgId, 'Public demo visitor', 'regulatory_item_updated', 'regulatory_item', id, `${country}: status=${status}`);
    return { item: db.get('SELECT * FROM regulatory_items WHERE id = ?', id) };
  });

  app.post('/api/public/regulatory/:country/evidence', async (req, reply) => {
    const orgId = publicOrgId();
    const country = needStr((req.params as { country: string }).country, 'country', 2, 2).toUpperCase();
    const profile = db.get<{ id: number }>('SELECT id FROM regulatory_profiles WHERE org_id = ? AND country_code = ?', orgId, country);
    if (!profile) throw new HttpError(404, 'not_found', 'Regulatory workspace not found');
    const b = parseBody(req.body);
    const title = needStr(b.title, 'title', 3, 160);
    const reference = needStr(b.reference, 'reference', 3, 300);
    const note = optStr(b.note, 'note', 1000);
    let itemId: number | null = null;
    if (b.itemId !== undefined && b.itemId !== null) {
      itemId = needInt(b.itemId, 'itemId');
      const item = db.get<{ id: number }>('SELECT id FROM regulatory_items WHERE id = ? AND org_id = ? AND country_code = ?', itemId, orgId, country);
      if (!item) throw bad('itemId does not belong to this country workspace');
    }
    const uploader = optStr(b.uploaded_by, 'uploaded_by', 80, 'Public demo visitor (file not uploaded)');
    const id = insertRow(db, 'regulatory_evidence', {
      org_id: orgId, country_code: country, item_id: itemId, title, reference, note, uploaded_by: uploader, verified: 0,
    });
    if (itemId) {
      db.run(`UPDATE regulatory_items SET status = 'in_review', evidence_ref = ? WHERE id = ? AND org_id = ? AND status = 'pending'`, title, itemId, orgId);
    }
    audit(db, orgId, uploader, 'regulatory_evidence_recorded', 'regulatory_evidence', id, `${country}: ${title} (unverified record; binary upload not supported)`);
    return reply.code(201).send({ evidence: db.get('SELECT * FROM regulatory_evidence WHERE id = ?', id), note: 'Evidence metadata recorded. Only a reference is stored; no binary document upload exists in this MVP.' });
  });

  app.post('/api/public/regulatory/evidence/:id/verify', async (req) => {
    const orgId = publicOrgId();
    const id = needInt((req.params as { id: string }).id, 'id');
    const ev = db.get<{ id: number; verified: number }>('SELECT id, verified FROM regulatory_evidence WHERE id = ? AND org_id = ?', id, orgId);
    if (!ev) throw new HttpError(404, 'not_found', 'Evidence record not found');
    const b = parseBody(req.body);
    const reviewer = needStr(b.reviewer, 'reviewer', 3, 80);
    db.run(`UPDATE regulatory_evidence SET verified = 1, verified_by = ?, verified_at = datetime('now') WHERE id = ? AND org_id = ?`, reviewer, id, orgId);
    audit(db, orgId, reviewer, 'regulatory_evidence_verified', 'regulatory_evidence', id, `Reviewed by ${reviewer}. This is a demo record review, not a regulatory approval.`);
    return { evidence: db.get('SELECT * FROM regulatory_evidence WHERE id = ?', id) };
  });

  // ---------------- Research, clinical research, imaging research ----------------
  app.post('/api/public/research/notes', async (req, reply) => {
    const orgId = publicOrgId();
    const b = parseBody(req.body);
    const title = needStr(b.title, 'title', 3, 140);
    const notes = needStr(b.notes, 'notes', 3, 4000);
    let referenceId: number | null = null;
    if (b.reference_id !== undefined && b.reference_id !== null) {
      referenceId = needInt(b.reference_id, 'reference_id');
      const ref = db.get<{ id: number }>('SELECT id FROM research_references WHERE id = ? AND org_id = ?', referenceId, orgId);
      if (!ref) throw bad('reference_id does not belong to this organisation');
    }
    const id = insertRow(db, 'research_notes', { org_id: orgId, reference_id: referenceId, title, notes, created_by: optStr(b.created_by, 'created_by', 80, 'Demo researcher') });
    audit(db, orgId, 'Public demo visitor', 'research_note_created', 'research_note', id, title);
    return reply.code(201).send({ note: db.get('SELECT * FROM research_notes WHERE id = ?', id) });
  });

  app.post('/api/public/clinical/reviews', async (req, reply) => {
    const orgId = publicOrgId();
    const b = parseBody(req.body);
    const topicId = needInt(b.topicId, 'topicId');
    const topic = db.get<{ id: number }>('SELECT id FROM clinical_topics WHERE id = ? AND org_id = ?', topicId, orgId);
    if (!topic) throw new HttpError(404, 'not_found', 'Clinical research topic not found');
    if (b.restrictionAck !== true) throw bad('You must acknowledge the research-only restriction before opening a review.');
    const reviewer = needStr(b.reviewer, 'reviewer', 3, 80);
    const notes = optStr(b.notes, 'notes', 3000);
    const id = insertRow(db, 'clinical_reviews', { org_id: orgId, topic_id: topicId, reviewer, status: 'pending', restriction_ack: 1, notes });
    audit(db, orgId, reviewer, 'clinical_research_review_opened', 'clinical_review', id, `Research-only review for topic #${topicId}. No patient-specific recommendation generated.`);
    return reply.code(201).send({ review: db.get('SELECT * FROM clinical_reviews WHERE id = ?', id) });
  });

  app.post('/api/public/clinical/reviews/:id/decision', async (req) => {
    const orgId = publicOrgId();
    const id = needInt((req.params as { id: string }).id, 'id');
    const review = db.get<{ id: number; status: string; restriction_ack: number }>('SELECT id, status, restriction_ack FROM clinical_reviews WHERE id = ? AND org_id = ?', id, orgId);
    if (!review) throw new HttpError(404, 'not_found', 'Clinical research review not found');
    if (review.status !== 'pending') throw new HttpError(409, 'not_pending', 'This review is already decided');
    if (review.restriction_ack !== 1) throw new HttpError(409, 'restriction_not_acknowledged', 'Restriction acknowledgement is missing');
    const b = parseBody(req.body);
    const decision = needEnum(b.decision, 'decision', ['approved_research', 'returned'] as const);
    const reviewer = needStr(b.reviewer, 'reviewer', 3, 80);
    const notes = optStr(b.notes, 'notes', 3000);
    db.run(`UPDATE clinical_reviews SET status = ?, reviewer = ?, notes = CASE WHEN ? != '' THEN ? ELSE notes END, reviewed_at = datetime('now') WHERE id = ? AND org_id = ?`, decision, reviewer, notes, notes, id, orgId);
    audit(db, orgId, reviewer, 'clinical_research_review_decided', 'clinical_review', id, `decision=${decision}. Research workspace only; no clinical use authorized.`);
    return { review: db.get('SELECT * FROM clinical_reviews WHERE id = ?', id) };
  });

  app.post('/api/public/imaging/evaluations', async (req, reply) => {
    const orgId = publicOrgId();
    const b = parseBody(req.body);
    const sampleId = needInt(b.sampleId, 'sampleId');
    const sample = db.get<{ id: number; sample_ref: string; file_ref: string; metadata_json: string; is_synthetic: number }>('SELECT id, sample_ref, file_ref, metadata_json, is_synthetic FROM imaging_samples WHERE id = ? AND org_id = ?', sampleId, orgId);
    if (!sample) throw new HttpError(404, 'not_found', 'Imaging sample not found');
    if (b.confirmSynthetic !== true) throw bad('You must confirm that the sample is a synthetic phantom and not for diagnostic use.');
    const modelRef = needStr(b.modelRef, 'modelRef', 2, 100);
    const notes = optStr(b.notes, 'notes', 2000);
    let metadata: Record<string, unknown> = {};
    try { metadata = JSON.parse(sample.metadata_json) as Record<string, unknown>; } catch { metadata = {}; }
    const checks = [
      { key: 'synthetic_confirmed', label: 'Sample is flagged synthetic and not a patient image', passed: sample.is_synthetic === 1 },
      { key: 'metadata_present', label: 'Metadata fields are present', passed: Object.keys(metadata).length > 0 },
      { key: 'viewer_asset_reference', label: 'Viewer asset reference is present', passed: Boolean(sample.file_ref) },
      { key: 'model_connected', label: 'Validated diagnostic model connected', passed: false, note: 'No diagnostic model is connected. No accuracy metric is produced.' },
    ];
    const id = insertRow(db, 'imaging_evaluations', {
      org_id: orgId, sample_id: sampleId, model_ref: modelRef, status: 'protocol_ready', checks_json: JSON.stringify(checks), notes, created_by: optStr(b.created_by, 'created_by', 80, 'Demo researcher'),
    });
    audit(db, orgId, 'Public demo visitor', 'imaging_protocol_check_recorded', 'imaging_evaluation', id, `${sample.sample_ref}; pipeline check only; no diagnostic result`);
    return reply.code(201).send({ evaluation: db.get('SELECT * FROM imaging_evaluations WHERE id = ?', id), note: 'Protocol readiness check only. No diagnostic accuracy is measured or claimed.' });
  });

  // ---------------- Organisation settings, incidents, accelerators ----------------
  app.patch('/api/public/organization', async (req) => {
    const orgId = publicOrgId();
    const b = parseBody(req.body);
    const sets: string[] = [];
    const params: unknown[] = [];
    if (b.name_en !== undefined) { sets.push('name_en = ?'); params.push(needStr(b.name_en, 'name_en', 3, 100)); }
    if (b.name_ar !== undefined) { sets.push('name_ar = ?'); params.push(needStr(b.name_ar, 'name_ar', 3, 100)); }
    if (b.country_code !== undefined) {
      const code = needEnum(b.country_code, 'country_code', ['AE', 'SA', 'QA', 'BH', 'OM', 'KW'] as const);
      sets.push('country_code = ?', 'currency = ?', 'timezone = ?');
      params.push(code, COUNTRY_SETTINGS[code].currency, COUNTRY_SETTINGS[code].timezone);
    }
    if (b.date_format !== undefined) { sets.push('date_format = ?'); params.push(needEnum(b.date_format, 'date_format', ['DD/MM/YYYY', 'YYYY-MM-DD'] as const)); }
    if (b.data_region !== undefined) { sets.push('data_region = ?'); params.push(optStr(b.data_region, 'data_region', 160)); }
    if (!sets.length) throw bad('No supported field was supplied');
    db.run(`UPDATE organizations SET ${sets.join(', ')} WHERE id = ?`, ...params, orgId);
    audit(db, orgId, 'Public demo visitor', 'organization_settings_updated', 'organization', orgId, `fields: ${sets.join(', ')}`);
    return { org: db.get('SELECT id, slug, name_en, name_ar, country_code, currency, timezone, date_format, data_region, is_demo FROM organizations WHERE id = ?', orgId) };
  });

  app.post('/api/public/security/incidents', async (req, reply) => {
    const orgId = publicOrgId();
    const b = parseBody(req.body);
    const title = needStr(b.title, 'title', 3, 140);
    const severity = needEnum(b.severity, 'severity', ['low', 'medium', 'high', 'critical'] as const);
    const description = needStr(b.description, 'description', 5, 2000);
    const owner = optStr(b.owner, 'owner', 80, 'Demo security owner');
    const id = insertRow(db, 'security_incidents', { org_id: orgId, title, severity, status: 'open', owner, description });
    audit(db, orgId, 'Public demo visitor', 'security_incident_opened', 'security_incident', id, `${severity}: ${title}`);
    return reply.code(201).send({ incident: db.get('SELECT * FROM security_incidents WHERE id = ?', id) });
  });

  app.patch('/api/public/security/incidents/:id', async (req) => {
    const orgId = publicOrgId();
    const id = needInt((req.params as { id: string }).id, 'id');
    const inc = db.get<{ id: number }>('SELECT id FROM security_incidents WHERE id = ? AND org_id = ?', id, orgId);
    if (!inc) throw new HttpError(404, 'not_found', 'Security incident not found');
    const b = parseBody(req.body);
    const status = needEnum(b.status, 'status', ['open', 'contained', 'resolved'] as const);
    db.run(`UPDATE security_incidents SET status = ?, resolved_at = CASE WHEN ? = 'resolved' THEN datetime('now') ELSE NULL END WHERE id = ? AND org_id = ?`, status, status, id, orgId);
    audit(db, orgId, 'Public demo visitor', 'security_incident_updated', 'security_incident', id, `status=${status}`);
    return { incident: db.get('SELECT * FROM security_incidents WHERE id = ?', id) };
  });

  app.patch('/api/public/accelerators/:id', async (req) => {
    const orgId = publicOrgId();
    const id = needInt((req.params as { id: string }).id, 'id');
    const acc = db.get<{ id: number }>('SELECT id FROM accelerators WHERE id = ? AND org_id = ?', id, orgId);
    if (!acc) throw new HttpError(404, 'not_found', 'Accelerator workspace not found');
    const b = parseBody(req.body);
    const sets: string[] = [];
    const params: unknown[] = [];
    if (b.status !== undefined) { sets.push('status = ?'); params.push(needEnum(b.status, 'status', ['not_started', 'preparing', 'ready_to_apply'] as const)); }
    if (b.next_step !== undefined) { sets.push('next_step = ?'); params.push(optStr(b.next_step, 'next_step', 300)); }
    if (!sets.length) throw bad('No supported field was supplied');
    db.run(`UPDATE accelerators SET ${sets.join(', ')} WHERE id = ? AND org_id = ?`, ...params, id, orgId);
    audit(db, orgId, 'Public demo visitor', 'accelerator_workspace_updated', 'accelerator', id, sets.join(', '));
    return { accelerator: db.get('SELECT * FROM accelerators WHERE id = ?', id) };
  });

  app.patch('/api/public/accelerator-tasks/:id', async (req) => {
    const orgId = publicOrgId();
    const id = needInt((req.params as { id: string }).id, 'id');
    const task = db.get<{ id: number }>('SELECT id FROM accelerator_tasks WHERE id = ? AND org_id = ?', id, orgId);
    if (!task) throw new HttpError(404, 'not_found', 'Accelerator task not found');
    const b = parseBody(req.body);
    if (typeof b.done !== 'boolean') throw bad('done must be a boolean');
    db.run('UPDATE accelerator_tasks SET done = ? WHERE id = ? AND org_id = ?', b.done ? 1 : 0, id, orgId);
    audit(db, orgId, 'Public demo visitor', 'accelerator_task_updated', 'accelerator_task', id, `done=${b.done}`);
    return { task: db.get('SELECT * FROM accelerator_tasks WHERE id = ?', id) };
  });

  // ---------------- Inventory adjustment (demo) ----------------
  app.patch('/api/public/inventory/:id', async (req) => {
    const orgId = publicOrgId();
    const id = needInt((req.params as { id: string }).id, 'id');
    const item = db.get<{ id: number; quantity: number }>('SELECT id, quantity FROM inventory WHERE id = ? AND org_id = ?', id, orgId);
    if (!item) throw new HttpError(404, 'not_found', 'Inventory item not found');
    const b = parseBody(req.body);
    let next = item.quantity;
    if (b.quantity !== undefined) next = needInt(b.quantity, 'quantity');
    if (b.delta !== undefined) next = item.quantity + needInt(b.delta, 'delta');
    if (next < 0) throw bad('quantity cannot be negative');
    db.run(`UPDATE inventory SET quantity = ?, updated_at = datetime('now') WHERE id = ? AND org_id = ?`, next, id, orgId);
    audit(db, orgId, 'Public demo visitor', 'inventory_adjusted', 'inventory', id, `quantity ${item.quantity} -> ${next}`);
    return { item: db.get('SELECT * FROM inventory WHERE id = ?', id) };
  });

  // ---------------- Exports & interoperability tools ----------------
  app.get('/api/public/export/analytics', async (req, reply) => {
    const orgId = publicOrgId();
    const lang = (req.query as { lang?: string }).lang === 'ar' ? 'ar' : 'en';
    const a = getAnalytics(db, orgId);
    const ar = lang === 'ar';
    const rows: Array<Array<string | number>> = [];
    rows.push([ar ? 'تقرير ميدنكسوس التحليلي — بيانات اصطناعية' : 'MEDNEXUS AI analytics report — SYNTHETIC DEMO DATA']);
    rows.push([ar ? 'الفترة' : 'Period', `${a.kpis.periodStart} → ${a.kpis.periodEnd}`]);
    rows.push([]);
    rows.push([ar ? 'المؤشر' : 'KPI', ar ? 'القيمة' : 'Value']);
    rows.push([ar ? 'متوسط إشغال الأسرّة %' : 'Average bed occupancy %', a.kpis.avgBedOccupancyPct]);
    rows.push([ar ? 'إجمالي زيارات العيادات الخارجية' : 'Total outpatient visits', a.kpis.opdVisitsTotal]);
    rows.push([ar ? 'إجمالي الدخول للمستشفى' : 'Total inpatient admissions', a.kpis.inpatientAdmissionsTotal]);
    rows.push([ar ? 'متوسط استخدام المعدات %' : 'Average equipment utilization %', a.kpis.avgEquipmentUtilizationPct]);
    rows.push([ar ? 'متوسط نسبة عدم الحضور %' : 'Average no-show rate %', a.kpis.avgNoShowRatePct]);
    rows.push([ar ? 'نسبة اكتمال المواعيد %' : 'Appointment completion rate %', a.kpis.appointmentCompletionRatePct]);
    rows.push([ar ? 'أصناف منخفضة المخزون' : 'Low-stock items', a.kpis.lowStockItems]);
    rows.push([ar ? 'مهام إدارية مفتوحة' : 'Open administrative tasks', a.kpis.openTasks]);
    rows.push([]);
    rows.push([ar ? 'القسم' : 'Department', ar ? 'الميزانية الشهرية بالدولار (اصطناعية)' : 'Monthly budget USD (synthetic)']);
    for (const e of a.expenses) rows.push([ar ? e.name_ar : e.name_en, e.budget_usd]);
    rows.push([]);
    rows.push([ar ? 'حالة الموعد' : 'Appointment status', ar ? 'العدد' : 'Count']);
    for (const s of a.apptByStatus) rows.push([s.status, s.c]);
    reply.header('Content-Type', 'text/csv; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="mednexus-synthetic-analytics-${lang}.csv"`);
    return reply.send(toCsv(rows));
  });

  app.get('/api/public/export/research', async (req, reply) => {
    const orgId = publicOrgId();
    const lang = (req.query as { lang?: string }).lang === 'ar' ? 'ar' : 'en';
    const ar = lang === 'ar';
    const refs = db.all<{ id: number; title: string; authors: string; year: number; source: string; url: string; category: string; tags: string }>('SELECT * FROM research_references WHERE org_id = ? ORDER BY id', orgId);
    const notes = db.all<{ id: number; reference_id: number | null; title: string; notes: string; created_by: string; created_at: string }>('SELECT * FROM research_notes WHERE org_id = ? ORDER BY id', orgId);
    const rows: Array<Array<string | number>> = [
      [ar ? 'مساحة أبحاث ميدنكسوس — مراجع منسقة وملاحظات' : 'MEDNEXUS research workspace — curated references and notes'],
      [ar ? 'تحقق من كل مصدر قبل الاستشهاد. لم يتم توليد مراجع وهمية.' : 'Verify every source before citing. No references were generated or invented.'],
      [],
      [ar ? 'العنوان' : 'Title', ar ? 'المؤلفون' : 'Authors', ar ? 'السنة' : 'Year', ar ? 'المصدر' : 'Source', 'URL', ar ? 'التصنيف' : 'Category', ar ? 'الكلمات المفتاحية' : 'Tags', ar ? 'ملاحظاتك' : 'Workspace notes'],
    ];
    for (const r of refs) {
      const rn = notes.filter((n) => n.reference_id === r.id);
      const noteText = rn.map((n) => `[${n.title}] ${n.notes}`).join(' | ');
      rows.push([r.title, r.authors, r.year, r.source, r.url, r.category, r.tags, noteText]);
    }
    for (const n of notes.filter((n) => !n.reference_id)) rows.push([n.title, '', '', 'Workspace note', '', '', '', n.notes]);
    reply.header('Content-Type', 'text/csv; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="mednexus-research-export-${lang}.csv"`);
    return reply.send(toCsv(rows));
  });

  app.get('/api/public/interop/fhir/bundle', async (_req, reply) => {
    const bundle = buildFhirBundle(db, publicOrgId());
    reply.header('Content-Type', 'application/fhir+json; charset=utf-8');
    reply.header('Content-Disposition', 'attachment; filename="mednexus-synthetic-fhir-bundle.json"');
    return reply.send(bundle);
  });

  app.get('/api/public/interop/hl7/siu/:id', async (req, reply) => {
    const id = needInt((req.params as { id: string }).id, 'id');
    const msg = buildHl7Siu(db, publicOrgId(), id);
    if (!msg) throw new HttpError(404, 'not_found', 'Appointment not found for HL7 SIU generation');
    audit(db, publicOrgId(), 'Public demo visitor', 'hl7_siu_generated', 'appointment', id, 'Synthetic SIU^S12 message generated locally. No interface sent.');
    reply.header('Content-Type', 'text/plain; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="mednexus-synthetic-siu-${id}.hl7"`);
    return reply.send(msg.message);
  });

  // ---------------- Enterprise API (authenticated, tenant-scoped, RBAC) ----------------
  app.post('/api/auth/login', {
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
  }, async (req, reply) => {
    const b = parseBody(req.body);
    const email = needStr(b.email, 'email', 3, 160).toLowerCase();
    const password = typeof b.password === 'string' ? b.password : '';
    const user = db.get<{ id: number; org_id: number; email: string; name: string; role: Role; password_hash: string; password_salt: string; active: number }>(
      'SELECT * FROM users WHERE email = ? AND active = 1', email,
    );
    if (!user || !password || !verifyPassword(password, user.password_salt, user.password_hash)) {
      if (user) audit(db, user.org_id, email, 'login_failed', 'user', user.id, 'Invalid password');
      throw new HttpError(401, 'invalid_credentials', 'Invalid email or password.');
    }
    const ttl = Math.max(300, Number(process.env.SESSION_TTL_SECONDS || 28800));
    const token = signToken({ sub: user.id, orgId: user.org_id, email: user.email, name: user.name, role: user.role }, sessionSecret, ttl);
    audit(db, user.org_id, user.email, 'login_success', 'user', user.id, `role=${user.role}`, user.role);
    const org = db.get('SELECT id, slug, name_en, name_ar, country_code, currency, timezone, data_region FROM organizations WHERE id = ?', user.org_id);
    return { token, tokenType: 'Bearer', expiresIn: ttl, user: { id: user.id, email: user.email, name: user.name, role: user.role, orgId: user.org_id }, org };
  });

  app.get('/api/enterprise/me', async (req, reply) => {
    const s = auth(req, reply);
    if (!s) return;
    const org = db.get('SELECT id, slug, name_en, name_ar, country_code, currency, timezone, data_region FROM organizations WHERE id = ?', s.orgId);
    const counts = {
      appointments: db.get<{ c: number }>('SELECT COUNT(*) AS c FROM appointments WHERE org_id = ?', s.orgId)?.c ?? 0,
      tasks: db.get<{ c: number }>('SELECT COUNT(*) AS c FROM tasks WHERE org_id = ?', s.orgId)?.c ?? 0,
      auditEvents: db.get<{ c: number }>('SELECT COUNT(*) AS c FROM audit_events WHERE org_id = ?', s.orgId)?.c ?? 0,
    };
    return { user: { id: s.sub, email: s.email, name: s.name, role: s.role, orgId: s.orgId }, org, counts, expiresAt: new Date(s.exp * 1000).toISOString() };
  });

  app.get('/api/enterprise/appointments', async (req, reply) => {
    const s = auth(req, reply, ['admin', 'operations', 'clinician', 'viewer']);
    if (!s) return;
    return { appointments: db.all('SELECT * FROM appointments WHERE org_id = ? ORDER BY appointment_date, appointment_time, id', s.orgId) };
  });

  app.post('/api/enterprise/appointments', async (req, reply) => {
    const s = auth(req, reply, ['admin', 'operations']);
    if (!s) return;
    const b = parseBody(req.body);
    const department = needStr(b.department, 'department', 2, 80);
    const dept = db.get<{ id: number; hospital_id: number; name_ar: string }>('SELECT id, hospital_id, name_ar FROM departments WHERE org_id = ? AND name_en = ?', s.orgId, department);
    if (!dept) throw bad('department is not in this tenant directory');
    const date = needDate(b.date, 'date');
    if (date < todayStr()) throw bad('date cannot be in the past');
    const time = needTime(b.time, 'time');
    const type = needEnum(b.type ?? 'consultation', 'type', APPT_TYPES);
    const locale = needEnum(b.locale ?? 'en', 'locale', ['en', 'ar'] as const);
    const patientName = prefixSynthetic(needStr(b.patientName, 'patientName', 2, 80));
    const conflict = db.get<{ id: number }>(
      `SELECT id FROM appointments WHERE org_id = ? AND hospital_id = ? AND appointment_date = ? AND appointment_time = ? AND status IN ('requested','confirmed')`,
      s.orgId, dept.hospital_id, date, time,
    );
    if (conflict) throw new HttpError(409, 'slot_conflict', 'Slot already held in this tenant.');
    const id = insertRow(db, 'appointments', {
      org_id: s.orgId, hospital_id: dept.hospital_id, patient_name: patientName, mrn: '', department, department_ar: dept.name_ar,
      appointment_date: date, appointment_time: time, type, channel: 'enterprise_api', status: 'requested', locale, notes: 'Enterprise API (synthetic MVP data only).',
    });
    audit(db, s.orgId, s.email, 'enterprise_appointment_created', 'appointment', id, `${department} ${date} ${time}`, s.role);
    return reply.code(201).send({ appointment: db.get('SELECT * FROM appointments WHERE id = ?', id) });
  });

  app.get('/api/enterprise/audit', async (req, reply) => {
    const s = auth(req, reply, ['admin']);
    if (!s) return;
    return { auditEvents: db.all('SELECT * FROM audit_events WHERE org_id = ? ORDER BY id DESC LIMIT 100', s.orgId) };
  });

  app.get('/api/enterprise/notes', async (req, reply) => {
    const s = auth(req, reply, ['admin', 'clinician', 'viewer']);
    if (!s) return;
    return { notes: db.all('SELECT id, kind, title, encounter_ref, status, current_version, approved_by, approved_at, updated_at FROM notes WHERE org_id = ? ORDER BY id DESC', s.orgId) };
  });

  app.post('/api/enterprise/agents/:key/run', async (req, reply) => {
    const s = auth(req, reply, ['admin']);
    if (!s) return;
    const key = needStr((req.params as { key: string }).key, 'key', 2, 40);
    const b = parseBody(req.body ?? {});
    const run = runAgent(db, s.orgId, key, b.input ?? {}, s.email);
    return reply.code(201).send({ run });
  });

  // ---------------- Static frontend (production) & 404 ----------------
  let staticReady = false;
  const distDir = opts.distDir ?? resolve(process.cwd(), 'dist');
  if (opts.serveStatic !== false && existsSync(join(distDir, 'index.html'))) {
    await app.register(fastifyStatic, { root: distDir, wildcard: false, index: false, cacheControl: true, maxAge: '1h' });
    staticReady = true;
  }

  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api/') || req.url === '/api') return reply.code(404).send({ error: 'not_found', message: 'API route not found' });
    if (staticReady && req.method === 'GET') {
      reply.header('Cache-Control', 'no-cache');
      return reply.type('text/html; charset=utf-8').sendFile('index.html');
    }
    return reply.code(404).send({ error: 'not_found', message: 'Not found' });
  });

  app.setErrorHandler((err: unknown, req, reply) => {
    if (err instanceof HttpError) return reply.code(err.status).send({ error: err.code, message: err.message });
    if (err instanceof AgentError) return reply.code(err.status).send({ error: err.code, message: err.message });
    const e = err as { statusCode?: number; code?: string; message?: string; validation?: unknown };
    if (e.statusCode === 429) return reply.code(429).send({ error: 'rate_limited', message: 'Too many requests. Try again shortly.' });
    if (e.validation) return reply.code(400).send({ error: 'validation_error', message: e.message || 'Request validation failed.' });
    if (e.statusCode && e.statusCode >= 400 && e.statusCode < 500) return reply.code(e.statusCode).send({ error: e.code || 'bad_request', message: e.message || 'Bad request.' });
    req.log.error({ err }, 'Unhandled request error');
    return reply.code(500).send({ error: 'internal_error', message: 'Unexpected server error. No internal details were exposed.' });
  });

  return app;
}
