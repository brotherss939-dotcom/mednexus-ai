import type { AppDb } from './db.ts';
import { audit, insertRow } from './db.ts';
import { generateDraft } from './drafts.ts';

export class AgentError extends Error {
  status: number;
  code: string;
  constructor(code: string, message: string, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

interface AgentRow {
  id: number;
  agent_key: string;
  name_en: string;
  name_ar: string;
  permissions: string;
  requires_approval: number;
  enabled: number;
}

export interface AgentRunRow {
  id: number;
  org_id: number;
  agent_id: number;
  trigger_type: string;
  input_json: string;
  output_json: string;
  status: 'success' | 'failed' | 'pending_approval' | 'rejected';
  validation: string;
  error: string;
  requires_approval: number;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
}

const todayStr = () => new Date().toISOString().slice(0, 10);
const addDaysStr = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const cleanActor = (actor: unknown, fallback: string) =>
  typeof actor === 'string' && actor.trim() ? actor.trim().slice(0, 80) : fallback;

function getAgent(db: AppDb, orgId: number, key: string): AgentRow {
  const agent = db.get<AgentRow>('SELECT * FROM agents WHERE org_id = ? AND agent_key = ?', orgId, key);
  if (!agent) throw new AgentError('unknown_agent', 'Agent not found', 404);
  if (!agent.enabled) throw new AgentError('agent_disabled', 'Agent is disabled', 409);
  return agent;
}

function createRun(
  db: AppDb, orgId: number, agent: AgentRow, trigger: string, input: Record<string, unknown>,
  output: Record<string, unknown>, status: AgentRunRow['status'], validation: string, error: string, pending: boolean,
): AgentRunRow {
  const id = insertRow(db, 'agent_runs', {
    org_id: orgId, agent_id: agent.id, trigger_type: trigger, input_json: JSON.stringify(input), output_json: JSON.stringify(output),
    status, validation, error, requires_approval: pending ? 1 : 0,
  });
  return db.get<AgentRunRow>('SELECT * FROM agent_runs WHERE id = ?', id)!;
}

function fillTemplate(text: string, vars: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? `{${k}}`);
}

export function computeKpis(db: AppDb, orgId: number) {
  const since = addDaysStr(todayStr(), -6);
  const avg = (key: string) =>
    db.get<{ v: number | null }>(
      'SELECT AVG(value) AS v FROM operational_metrics WHERE org_id = ? AND metric_key = ? AND metric_date >= ?', orgId, key, since,
    )?.v ?? 0;
  const sum = (key: string) =>
    db.get<{ v: number | null }>(
      'SELECT SUM(value) AS v FROM operational_metrics WHERE org_id = ? AND metric_key = ? AND metric_date >= ?', orgId, key, since,
    )?.v ?? 0;
  const total = sum('appointments_total');
  const completed = sum('appointments_completed');
  return {
    periodStart: since,
    periodEnd: todayStr(),
    avgBedOccupancyPct: Math.round(avg('bed_occupancy_pct') * 10) / 10,
    opdVisitsTotal: Math.round(sum('opd_visits')),
    inpatientAdmissionsTotal: Math.round(sum('inpatient_admissions')),
    avgEquipmentUtilizationPct: Math.round(avg('equipment_utilization_pct') * 10) / 10,
    avgNoShowRatePct: Math.round(avg('no_show_rate') * 10) / 10,
    appointmentCompletionRatePct: total > 0 ? Math.round((completed / total) * 1000) / 10 : 0,
    lowStockItems: db.get<{ c: number }>('SELECT COUNT(*) AS c FROM inventory WHERE org_id = ? AND quantity <= reorder_level', orgId)?.c ?? 0,
    openTasks: db.get<{ c: number }>('SELECT COUNT(*) AS c FROM tasks WHERE org_id = ? AND status != ?', orgId, 'done')?.c ?? 0,
    requestedAppointments: db.get<{ c: number }>('SELECT COUNT(*) AS c FROM appointments WHERE org_id = ? AND status = ?', orgId, 'requested')?.c ?? 0,
  };
}

export function runAgent(db: AppDb, orgId: number, key: string, rawInput: unknown, actorInput?: string): AgentRunRow {
  const agent = getAgent(db, orgId, key);
  const input: Record<string, unknown> = rawInput && typeof rawInput === 'object' && !Array.isArray(rawInput) ? (rawInput as Record<string, unknown>) : {};
  const actor = cleanActor(actorInput, 'Demo operator (synthetic demo)');
  const trigger = `manual:${actor}`;
  const fail = (message: string) => {
    const run = createRun(db, orgId, agent, trigger, input, { error: message }, 'failed', 'failed', message, false);
    audit(db, orgId, actor, 'agent_run_failed', 'agent_run', run.id, `${agent.agent_key}: ${message}`);
    return run;
  };

  try {
    switch (key) {
      case 'appointment': {
        const appointmentId = Number(input.appointmentId);
        if (!Number.isInteger(appointmentId) || appointmentId <= 0) return fail('Input validation failed: appointmentId must be a positive integer.');
        const appt = db.get<{ id: number; hospital_id: number; patient_name: string; mrn: string; department: string; department_ar: string; appointment_date: string; appointment_time: string; status: string; locale: string }>(
          'SELECT * FROM appointments WHERE id = ? AND org_id = ?', appointmentId, orgId,
        );
        if (!appt) return fail('Appointment not found in this organisation.');
        if (appt.status !== 'requested') return fail(`Appointment is "${appt.status}". Only "requested" appointments can be confirmed.`);
        if (appt.appointment_date < todayStr()) return fail('Appointment date is in the past. Request a new slot.');
        const conflict = db.get<{ id: number }>(
          `SELECT id FROM appointments WHERE org_id = ? AND hospital_id = ? AND appointment_date = ? AND appointment_time = ? AND id != ? AND status IN ('requested','confirmed')`,
          orgId, appt.hospital_id, appt.appointment_date, appt.appointment_time, appt.id,
        );
        if (conflict) return fail(`Slot unavailable: another appointment (#${conflict.id}) holds ${appt.appointment_date} ${appt.appointment_time}.`);
        db.run(`UPDATE appointments SET status = 'confirmed', updated_at = datetime('now') WHERE id = ? AND org_id = ?`, appt.id, orgId);
        const tpl = db.get<{ body_en: string; body_ar: string }>(`SELECT body_en, body_ar FROM templates WHERE org_id = ? AND template_key = 'appointment_confirmation'`, orgId);
        const hospital = db.get<{ name_en: string; name_ar: string }>('SELECT name_en, name_ar FROM hospitals WHERE id = ?', appt.hospital_id);
        const ar = appt.locale === 'ar';
        const message = fillTemplate((ar ? tpl?.body_ar : tpl?.body_en) ?? 'Appointment {ref} confirmed.', {
          patient: appt.patient_name, department: ar ? appt.department_ar || appt.department : appt.department,
          hospital: (ar ? hospital?.name_ar : hospital?.name_en) ?? 'Demo hospital', date: appt.appointment_date, time: appt.appointment_time, ref: `SYN-APT-${appt.id}`,
        });
        insertRow(db, 'reminders', {
          org_id: orgId, appointment_id: appt.id, channel: 'sms', language: appt.locale === 'ar' ? 'ar' : 'en', template_key: 'appointment_confirmation',
          audience: 'patient', status: 'outbox_preview', message,
        });
        const output = {
          appointmentId: appt.id, status: 'confirmed', date: appt.appointment_date, time: appt.appointment_time,
          confirmationPreview: message, delivery: 'Outbox preview only. No SMS or email provider is connected.',
        };
        const run = createRun(db, orgId, agent, trigger, input, output, 'success', 'passed', '', false);
        audit(db, orgId, actor, 'agent_appointment_confirmed', 'appointment', appt.id, `Agent run #${run.id}; outbox preview created`);
        return run;
      }

      case 'routing': {
        const taskId = Number(input.taskId);
        if (!Number.isInteger(taskId) || taskId <= 0) return fail('Input validation failed: taskId must be a positive integer.');
        const task = db.get<{ id: number; category: string; status: string; title_en: string }>('SELECT id, category, status, title_en FROM tasks WHERE id = ? AND org_id = ?', taskId, orgId);
        if (!task) return fail('Task not found in this organisation.');
        if (task.status === 'done') return fail('Task is already done and cannot be routed.');
        const routes: Record<string, { team: string; assignee: string }> = {
          facilities: { team: 'Facilities', assignee: 'Aisha Al Nuaimi' },
          inventory: { team: 'Supply chain', assignee: 'Youssef Karim' },
          procurement: { team: 'Procurement', assignee: 'Youssef Karim' },
          operations: { team: 'Operations', assignee: 'Aisha Al Nuaimi' },
          staffing: { team: 'Outpatient clinic', assignee: 'Tariq Al Ameri' },
          documentation: { team: 'Clinical documentation', assignee: 'Sara Al Balushi' },
          security: { team: 'Security', assignee: 'Demo Administrator' },
          equipment: { team: 'Laboratory', assignee: 'Mariam Al Kaabi' },
        };
        const route = routes[task.category.toLowerCase()] ?? { team: 'Operations', assignee: 'Aisha Al Nuaimi' };
        db.run(`UPDATE tasks SET assignee = ?, updated_at = datetime('now') WHERE id = ? AND org_id = ?`, route.assignee, task.id, orgId);
        const output = { taskId: task.id, title: task.title_en, category: task.category, routedTo: route.team, assignee: route.assignee };
        const run = createRun(db, orgId, agent, trigger, input, output, 'success', 'passed', '', false);
        audit(db, orgId, actor, 'agent_task_routed', 'task', task.id, `Agent run #${run.id}; routed to ${route.team}`);
        return run;
      }

      case 'documentation': {
        if (typeof input.transcript !== 'string' || input.transcript.trim().length < 30) return fail('Input validation failed: transcript must contain at least 30 characters.');
        if (input.transcript.length > 5000) return fail('Input validation failed: transcript must be 5000 characters or fewer.');
        const draft = generateDraft('soap', input.transcript.trim());
        const title = typeof input.title === 'string' && input.title.trim() ? input.title.trim().slice(0, 120) : `SYNTHETIC DEMO — Agent SOAP draft ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;
        const noteId = insertRow(db, 'notes', {
          org_id: orgId, patient_id: null, kind: 'soap', title, encounter_ref: 'ENC-AGENT-DRAFT', status: 'in_review', current_version: 1, created_by: `Documentation Agent (run by ${actor})`,
        });
        insertRow(db, 'note_versions', {
          org_id: orgId, note_id: noteId, version: 1, content_json: JSON.stringify(draft.content), change_reason: 'agent_draft_generated', created_by: 'documentation_agent',
        });
        const output = { noteId, title, kind: 'soap', status: 'in_review', disclaimer: draft.disclaimer, preview: draft.content, approvalRequired: 'A clinician must approve the draft in AI Scribe or from the run card.' };
        const run = createRun(db, orgId, agent, trigger, input, output, 'pending_approval', 'passed', '', true);
        audit(db, orgId, actor, 'agent_documentation_drafted', 'note', noteId, `Agent run #${run.id}; draft awaits clinician approval`);
        return run;
      }

      case 'inventory': {
        const low = db.all<{ id: number; item_code: string; name_en: string; name_ar: string; quantity: number; reorder_level: number; unit: string }>(
          'SELECT id, item_code, name_en, name_ar, quantity, reorder_level, unit FROM inventory WHERE org_id = ? AND quantity <= reorder_level ORDER BY (quantity * 1.0 / MAX(reorder_level, 1)) ASC', orgId,
        );
        if (low.length === 0) {
          const run = createRun(db, orgId, agent, trigger, input, { lowStockItems: [], message: 'All inventory items are above their reorder level.' }, 'success', 'passed', '', false);
          audit(db, orgId, actor, 'agent_inventory_checked', 'agent_run', run.id, 'No items below reorder level');
          return run;
        }
        const lines = low.map((i) => ({
          inventoryId: i.id, itemCode: i.item_code, name_en: i.name_en, name_ar: i.name_ar, quantityOnHand: i.quantity, reorderLevel: i.reorder_level, unit: i.unit,
          suggestedOrderQuantity: Math.max(i.reorder_level * 2 - i.quantity, 10),
        }));
        const output = {
          lowStockCount: lines.length, lines,
          requestTitle: `Draft purchase request — ${lines.length} low-stock item(s)`,
          note: 'Draft only. No order is placed. A manager must approve this run.',
        };
        const run = createRun(db, orgId, agent, trigger, input, output, 'pending_approval', 'passed', '', true);
        audit(db, orgId, actor, 'agent_inventory_alert_drafted', 'agent_run', run.id, `${lines.length} low-stock items; purchase request awaits manager approval`);
        return run;
      }

      case 'reporting': {
        const kpis = computeKpis(db, orgId);
        const title = `Synthetic operational report — week ending ${kpis.periodEnd}`;
        const reportId = insertRow(db, 'saved_reports', { org_id: orgId, title, period: `${kpis.periodStart} to ${kpis.periodEnd}`, data_json: JSON.stringify(kpis), created_by: actor });
        const output = { reportId, title, period: `${kpis.periodStart} to ${kpis.periodEnd}`, kpis, source: 'Synthetic operational metrics in the local database' };
        const run = createRun(db, orgId, agent, trigger, input, output, 'success', 'passed', '', false);
        audit(db, orgId, actor, 'agent_report_generated', 'saved_report', reportId, `Agent run #${run.id}; operational report saved`);
        return run;
      }

      case 'research': {
        const query = typeof input.query === 'string' ? input.query.trim() : '';
        if (query.length < 2 || query.length > 200) return fail('Input validation failed: query must contain 2 to 200 characters.');
        const tokens = query.toLowerCase().split(/[^a-z0-9\u0600-\u06FF]+/).filter((w) => w.length >= 2).slice(0, 8);
        const all = db.all<{ id: number; citation_key: string; title: string; authors: string; year: number; url: string; summary_en: string; summary_ar: string; tags: string }>(
          'SELECT id, citation_key, title, authors, year, url, summary_en, summary_ar, tags FROM research_references WHERE org_id = ?', orgId,
        );
        const scored = all
          .map((r) => {
            const hay = `${r.title} ${r.authors} ${r.tags} ${r.summary_en}`.toLowerCase();
            const score = tokens.reduce((acc, t) => acc + (hay.includes(t) ? 1 : 0), 0);
            return { r, score };
          })
          .filter((x) => x.score > 0)
          .sort((a, b) => b.score - a.score || a.r.id - b.r.id)
          .slice(0, 4);
        const output = {
          query,
          matches: scored.map(({ r, score }) => ({ id: r.id, citationKey: r.citation_key, title: r.title, authors: r.authors, year: r.year, url: r.url, tags: r.tags, score })),
          note: scored.length === 0 ? 'No match in the curated index. No reference was invented. Try broader terms or add a source after manual verification.' : 'Attributed matches from the curated reference index only. Verify each source before citing.',
        };
        const run = createRun(db, orgId, agent, trigger, input, output, 'success', 'passed', '', false);
        audit(db, orgId, actor, 'agent_research_search', 'agent_run', run.id, `Query: ${query}; ${scored.length} match(es)`);
        return run;
      }

      case 'compliance': {
        const missing = db.all<{ id: number; country_code: string; category: string; title_en: string; title_ar: string }>(
          `SELECT ri.id, ri.country_code, ri.category, ri.title_en, ri.title_ar FROM regulatory_items ri
           WHERE ri.org_id = ? AND ri.status IN ('pending','in_review')
             AND NOT EXISTS (SELECT 1 FROM regulatory_evidence e WHERE e.org_id = ri.org_id AND e.item_id = ri.id AND e.verified = 1)
           ORDER BY ri.country_code, ri.sort LIMIT 15`, orgId,
        );
        if (missing.length === 0) {
          const run = createRun(db, orgId, agent, trigger, input, { missingEvidence: [], message: 'Every open regulatory item has at least one verified evidence record.' }, 'success', 'passed', '', false);
          audit(db, orgId, actor, 'agent_compliance_checked', 'agent_run', run.id, 'No missing-evidence items');
          return run;
        }
        const output = {
          missingCount: missing.length,
          items: missing.map((m) => ({ itemId: m.id, country: m.country_code, category: m.category, title_en: m.title_en, title_ar: m.title_ar })),
          note: 'No approval is implied. A compliance task will be created only after human approval.',
        };
        const run = createRun(db, orgId, agent, trigger, input, output, 'pending_approval', 'passed', '', true);
        audit(db, orgId, actor, 'agent_compliance_reminders_drafted', 'agent_run', run.id, `${missing.length} regulatory item(s) without verified evidence; tasks await approval`);
        return run;
      }

      case 'security': {
        const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ');
        const rows = db.all<{ action: string; c: number }>('SELECT action, COUNT(*) AS c FROM audit_events WHERE org_id = ? AND created_at >= ? GROUP BY action ORDER BY c DESC', orgId, since);
        const incidents = db.all<{ id: number; title: string; severity: string; status: string }>(`SELECT id, title, severity, status FROM security_incidents WHERE org_id = ? AND status != 'resolved'`, orgId);
        const highOpen = incidents.filter((i) => i.severity === 'high' || i.severity === 'critical');
        const failedLogins = db.get<{ c: number }>(`SELECT COUNT(*) AS c FROM audit_events WHERE org_id = ? AND action = 'login_failed' AND created_at >= ?`, orgId, since)?.c ?? 0;
        const flags: string[] = [];
        if (highOpen.length > 0) flags.push(`${highOpen.length} open high or critical incident(s)`);
        if (failedLogins >= 5) flags.push(`${failedLogins} failed login attempts in the last 24 hours`);
        const output = {
          window: 'Last 24 hours',
          auditEventsByAction: rows.slice(0, 12),
          openIncidents: incidents,
          failedLogins,
          flags: flags.length > 0 ? flags : ['No high-severity rule triggered. This is a simple rule check, not a security certification.'],
          note: 'Monitoring summary only. No automatic account lockout or external alerting is configured in this MVP.',
        };
        const run = createRun(db, orgId, agent, trigger, input, output, 'pending_approval', 'passed', '', true);
        audit(db, orgId, actor, 'agent_security_summary_drafted', 'agent_run', run.id, `${rows.length} action type(s), ${flags.length} flag(s); summary awaits acknowledgement`);
        return run;
      }

      default:
        throw new AgentError('unknown_agent', 'Agent not implemented', 404);
    }
  } catch (err) {
    if (err instanceof AgentError) throw err;
    const message = err instanceof Error ? err.message : 'Unexpected agent error';
    const run = createRun(db, orgId, agent, trigger, input, { error: 'Unexpected error' }, 'failed', 'failed', `Execution error: ${message}`, false);
    audit(db, orgId, actor, 'agent_run_error', 'agent_run', run.id, `${agent.agent_key}: execution error`);
    return run;
  }
}

export function decideAgentRun(db: AppDb, orgId: number, runId: number, decision: unknown, actorInput?: string): AgentRunRow {
  if (decision !== 'approve' && decision !== 'reject') throw new AgentError('invalid_decision', 'decision must be "approve" or "reject"', 400);
  const run = db.get<AgentRunRow>('SELECT * FROM agent_runs WHERE id = ? AND org_id = ?', runId, orgId);
  if (!run) throw new AgentError('run_not_found', 'Agent run not found', 404);
  if (run.status !== 'pending_approval') throw new AgentError('not_pending', 'This run is not waiting for approval', 409);
  const agent = getAgent(db, orgId, db.get<{ agent_key: string }>('SELECT agent_key FROM agents WHERE id = ?', run.agent_id)!.agent_key);
  const actor = cleanActor(actorInput, 'Demo approver (synthetic demo)');
  const output = JSON.parse(run.output_json) as Record<string, unknown>;

  if (decision === 'reject') {
    if (agent.agent_key === 'documentation' && typeof output.noteId === 'number') {
      db.run(`UPDATE notes SET status = 'draft', updated_at = datetime('now') WHERE id = ? AND org_id = ?`, output.noteId, orgId);
    }
    db.run(`UPDATE agent_runs SET status = 'rejected', approved_by = ?, approved_at = datetime('now'), output_json = ? WHERE id = ? AND org_id = ?`,
      actor, JSON.stringify({ ...output, decision: { outcome: 'rejected', by: actor, note: 'No side effect was applied.' } }), runId, orgId);
    audit(db, orgId, actor, 'agent_run_rejected', 'agent_run', runId, `${agent.agent_key} rejected; no side effect applied`);
    return db.get<AgentRunRow>('SELECT * FROM agent_runs WHERE id = ?', runId)!;
  }

  let approvalNote = 'Approved and recorded.';
  if (agent.agent_key === 'documentation' && typeof output.noteId === 'number') {
    db.run(`UPDATE notes SET status = 'approved', approved_by = ?, approved_at = datetime('now'), updated_at = datetime('now') WHERE id = ? AND org_id = ?`, actor, output.noteId, orgId);
    approvalNote = 'Draft approved as a synthetic demonstration record.';
  } else if (agent.agent_key === 'inventory') {
    const count = Number(output.lowStockCount ?? 0);
    const taskId = insertRow(db, 'tasks', {
      org_id: orgId, hospital_id: db.get<{ id: number }>('SELECT id FROM hospitals WHERE org_id = ? ORDER BY id LIMIT 1', orgId)!.id,
      department: 'Administration', category: 'procurement', priority: 'high', status: 'open', assignee: 'Youssef Karim', due_date: addDaysStr(todayStr(), 2),
      title_en: `SYNTHETIC DEMO — Approved draft purchase request (${count} low-stock item(s))`,
      title_ar: `عرض اصطناعي — طلب شراء معتمد (${count} صنفاً منخفض المخزون)`,
    });
    approvalNote = `Approval recorded and procurement follow-up task #${taskId} created. No supplier order was sent.`;
  } else if (agent.agent_key === 'compliance') {
    const items = Array.isArray(output.items) ? (output.items as Array<{ country: string; title_en: string; title_ar: string; itemId: number }>) : [];
    const hospitalId = db.get<{ id: number }>('SELECT id FROM hospitals WHERE org_id = ? ORDER BY id LIMIT 1', orgId)!.id;
    const created: number[] = [];
    for (const item of items.slice(0, 5)) {
      created.push(insertRow(db, 'tasks', {
        org_id: orgId, hospital_id: hospitalId, department: 'Administration', category: 'compliance', priority: 'high', status: 'open', assignee: 'Demo Administrator', due_date: addDaysStr(todayStr(), 7),
        title_en: `SYNTHETIC DEMO — Upload verified evidence: ${item.country} — ${item.title_en}`,
        title_ar: `عرض اصطناعي — ارفع دليلاً موثقاً: ${item.country} — ${item.title_ar}`,
      }));
    }
    approvalNote = `Approval recorded. ${created.length} compliance follow-up task(s) created. No regulatory submission was made.`;
  } else if (agent.agent_key === 'security') {
    approvalNote = 'Security summary acknowledged. No external alert was sent.';
  }

  db.run(`UPDATE agent_runs SET status = 'success', approved_by = ?, approved_at = datetime('now'), output_json = ? WHERE id = ? AND org_id = ?`,
    actor, JSON.stringify({ ...output, decision: { outcome: 'approved', by: actor, note: approvalNote } }), runId, orgId);
  audit(db, orgId, actor, 'agent_run_approved', 'agent_run', runId, `${agent.agent_key}: ${approvalNote}`);
  return db.get<AgentRunRow>('SELECT * FROM agent_runs WHERE id = ?', runId)!;
}
