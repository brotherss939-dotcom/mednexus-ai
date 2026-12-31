import type { AppDb } from './db.ts';

const parse = <T>(text: string, fallback: T): T => {
  try { return JSON.parse(text) as T; } catch { return fallback; }
};
const round = (n: number | null | undefined, digits = 1) => {
  if (n === null || n === undefined || Number.isNaN(n)) return 0;
  return Math.round(n * 10 ** digits) / 10 ** digits;
};

export function getAnalytics(db: AppDb, orgId: number) {
  const today = new Date().toISOString().slice(0, 10);
  const since7d = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
  const m = db.get<Record<string, number | null>>(
    `SELECT
      AVG(CASE WHEN metric_key='bed_occupancy_pct' THEN value END) AS bed_avg,
      SUM(CASE WHEN metric_key='opd_visits' THEN value END) AS opd_total,
      SUM(CASE WHEN metric_key='inpatient_admissions' THEN value END) AS admissions_total,
      AVG(CASE WHEN metric_key='equipment_utilization_pct' THEN value END) AS equipment_avg,
      AVG(CASE WHEN metric_key='no_show_rate' THEN value END) AS noshow_avg,
      SUM(CASE WHEN metric_key='appointments_total' THEN value END) AS appt_total,
      SUM(CASE WHEN metric_key='appointments_completed' THEN value END) AS appt_completed
     FROM operational_metrics WHERE org_id = ? AND metric_date >= ?`, orgId, since7d,
  );
  const apptTotal = m?.appt_total ?? 0;
  const kpis = {
    periodStart: since7d, periodEnd: today,
    avgBedOccupancyPct: round(m?.bed_avg),
    opdVisitsTotal: Math.round(m?.opd_total ?? 0),
    inpatientAdmissionsTotal: Math.round(m?.admissions_total ?? 0),
    avgEquipmentUtilizationPct: round(m?.equipment_avg),
    avgNoShowRatePct: round(m?.noshow_avg),
    appointmentCompletionRatePct: apptTotal > 0 ? round(((m?.appt_completed ?? 0) / apptTotal) * 100) : 0,
    appointmentsTotal: Math.round(apptTotal),
    lowStockItems: db.get<{ c: number }>('SELECT COUNT(*) AS c FROM inventory WHERE org_id = ? AND quantity <= reorder_level', orgId)?.c ?? 0,
    openTasks: db.get<{ c: number }>('SELECT COUNT(*) AS c FROM tasks WHERE org_id = ? AND status != ?', orgId, 'done')?.c ?? 0,
  };
  const last14 = db.all<{ metric_date: string; bed: number | null; opd: number | null; equipment: number | null; noshow: number | null }>(
    `SELECT metric_date,
      AVG(CASE WHEN metric_key='bed_occupancy_pct' THEN value END) AS bed,
      SUM(CASE WHEN metric_key='opd_visits' THEN value END) AS opd,
      AVG(CASE WHEN metric_key='equipment_utilization_pct' THEN value END) AS equipment,
      AVG(CASE WHEN metric_key='no_show_rate' THEN value END) AS noshow
     FROM operational_metrics WHERE org_id = ? AND metric_date >= date('now','-13 day') GROUP BY metric_date ORDER BY metric_date`, orgId,
  ).map((r) => ({ date: r.metric_date, bed: round(r.bed), opd: Math.round(r.opd ?? 0), equipment: round(r.equipment), noshow: round(r.noshow) }));
  const expenses = db.all<{ name_en: string; name_ar: string; budget_usd: number }>(
    'SELECT name_en, name_ar, budget_usd FROM departments WHERE org_id = ? ORDER BY budget_usd DESC', orgId,
  );
  const deptPerformance = db.all<{ name_en: string; name_ar: string; kpi_score: number; occupancy_pct: number; wait_minutes: number; satisfaction_pct: number; staff_count: number; beds: number }>(
    'SELECT name_en, name_ar, kpi_score, occupancy_pct, wait_minutes, satisfaction_pct, staff_count, beds FROM departments WHERE org_id = ? ORDER BY kpi_score DESC', orgId,
  );
  const apptByStatus = db.all<{ status: string; c: number }>('SELECT status, COUNT(*) AS c FROM appointments WHERE org_id = ? GROUP BY status', orgId);
  const apptByChannel = db.all<{ channel: string; c: number }>('SELECT channel, COUNT(*) AS c FROM appointments WHERE org_id = ? GROUP BY channel ORDER BY c DESC', orgId);
  const lowStock = db.all<{ id: number; item_code: string; name_en: string; name_ar: string; quantity: number; reorder_level: number; unit: string }>(
    'SELECT id, item_code, name_en, name_ar, quantity, reorder_level, unit FROM inventory WHERE org_id = ? AND quantity <= reorder_level ORDER BY quantity * 1.0 / MAX(reorder_level,1)', orgId,
  );
  return { generatedAt: new Date().toISOString(), source: 'Synthetic demonstration data', kpis, last14, expenses, deptPerformance, apptByStatus, apptByChannel, lowStock };
}

export function getBootstrap(db: AppDb, orgId: number) {
  const org = db.get('SELECT id, slug, name_en, name_ar, country_code, currency, timezone, date_format, data_region, is_demo FROM organizations WHERE id = ?', orgId);
  if (!org) throw new Error('Organisation not found');
  const hospitals = db.all('SELECT * FROM hospitals WHERE org_id = ? ORDER BY id', orgId);
  const departments = db.all('SELECT * FROM departments WHERE org_id = ? ORDER BY id', orgId);
  const staff = db.all('SELECT * FROM staff WHERE org_id = ? ORDER BY id', orgId);
  const patients = db.all('SELECT id, mrn, name_en, name_ar, gender, birth_year, preferred_language, consent_status, is_synthetic FROM patients WHERE org_id = ? ORDER BY id', orgId);
  const appointments = db.all(
    `SELECT a.*, p.name_ar AS patient_name_ar FROM appointments a LEFT JOIN patients p ON p.id = a.patient_id WHERE a.org_id = ? ORDER BY a.appointment_date DESC, a.appointment_time DESC, a.id DESC`, orgId,
  );
  const tasks = db.all('SELECT * FROM tasks WHERE org_id = ? ORDER BY CASE status WHEN \'open\' THEN 0 WHEN \'in_progress\' THEN 1 ELSE 2 END, due_date, id', orgId);
  const inventory = db.all('SELECT * FROM inventory WHERE org_id = ? ORDER BY name_en', orgId);
  const equipment = db.all('SELECT * FROM equipment WHERE org_id = ? ORDER BY id', orgId);
  const facilities = db.all('SELECT * FROM facilities WHERE org_id = ? ORDER BY id', orgId);
  const documents = db.all('SELECT * FROM documents WHERE org_id = ? ORDER BY created_at DESC, id DESC', orgId);
  const documentAccess = db.all(
    'SELECT da.*, d.title AS document_title, d.title_ar AS document_title_ar FROM document_access da JOIN documents d ON d.id = da.document_id WHERE da.org_id = ? ORDER BY da.accessed_at DESC LIMIT 60', orgId,
  );
  const consents = db.all(
    'SELECT c.*, p.mrn, p.name_en AS patient_name_en, p.name_ar AS patient_name_ar FROM consents c JOIN patients p ON p.id = c.patient_id WHERE c.org_id = ? ORDER BY p.mrn, c.purpose', orgId,
  );
  const noteRows = db.all<Record<string, unknown> & { id: number }>('SELECT * FROM notes WHERE org_id = ? ORDER BY updated_at DESC, id DESC', orgId);
  const versionRows = db.all<{ note_id: number; version: number; content_json: string; change_reason: string; created_by: string; created_at: string }>(
    'SELECT note_id, version, content_json, change_reason, created_by, created_at FROM note_versions WHERE org_id = ? ORDER BY note_id, version', orgId,
  );
  const notes = noteRows.map((n) => {
    const versions = versionRows.filter((v) => v.note_id === n.id).map((v) => ({ ...v, content: parse<Record<string, string>>(v.content_json, {}) }));
    return { ...n, versions, current_content: versions.length ? versions[versions.length - 1].content : {} };
  });
  const agents = db.all('SELECT id, agent_key, name_en, name_ar, description_en, description_ar, trigger_en, trigger_ar, permissions, requires_approval, enabled FROM agents WHERE org_id = ? ORDER BY id', orgId);
  const agentRuns = db.all<Record<string, unknown> & { output_json: string; input_json: string }>(
    `SELECT r.*, a.agent_key, a.name_en AS agent_name_en, a.name_ar AS agent_name_ar FROM agent_runs r JOIN agents a ON a.id = r.agent_id WHERE r.org_id = ? ORDER BY r.id DESC LIMIT 60`, orgId,
  ).map((r) => ({ ...r, input: parse<Record<string, unknown>>(r.input_json, {}), output: parse<Record<string, unknown>>(r.output_json, {}) }));
  const savedReports = db.all<Record<string, unknown> & { data_json: string }>('SELECT * FROM saved_reports WHERE org_id = ? ORDER BY id DESC LIMIT 20', orgId).map((r) => ({ ...r, data: parse<Record<string, unknown>>(r.data_json, {}) }));
  const references = db.all<Record<string, unknown>>('SELECT * FROM research_references WHERE org_id = ? ORDER BY id', orgId).map((r) => ({ ...r, tags: String(r.tags || '').split(',').map((t) => t.trim()).filter(Boolean) }));
  const researchNotes = db.all('SELECT * FROM research_notes WHERE org_id = ? ORDER BY id DESC', orgId);
  const clinicalTopics = db.all<Record<string, unknown> & { reference_keys: string }>('SELECT * FROM clinical_topics WHERE org_id = ? ORDER BY id', orgId).map((t) => ({ ...t, reference_keys: t.reference_keys.split(',').map((k) => k.trim()).filter(Boolean) }));
  const clinicalReviews = db.all('SELECT * FROM clinical_reviews WHERE org_id = ? ORDER BY id DESC', orgId);
  const regulatoryProfiles = db.all<Record<string, unknown> & { authorities_json: string }>('SELECT * FROM regulatory_profiles WHERE org_id = ? ORDER BY id', orgId).map((p) => ({ ...p, authorities: parse<Array<{ en: string; ar: string }>>(p.authorities_json, []) }));
  const regulatoryItems = db.all('SELECT * FROM regulatory_items WHERE org_id = ? ORDER BY country_code, sort', orgId);
  const regulatoryEvidence = db.all('SELECT * FROM regulatory_evidence WHERE org_id = ? ORDER BY id DESC', orgId);
  const integrations = db.all('SELECT * FROM integrations WHERE org_id = ? ORDER BY id', orgId);
  const securityControls = db.all('SELECT * FROM security_controls WHERE org_id = ? ORDER BY CASE status WHEN \'failed\' THEN 0 WHEN \'pending\' THEN 1 ELSE 2 END, id', orgId);
  const securityIncidents = db.all('SELECT * FROM security_incidents WHERE org_id = ? ORDER BY id DESC', orgId);
  const investorMilestones = db.all('SELECT * FROM investor_milestones WHERE org_id = ? ORDER BY sort', orgId);
  const accelerators = db.all<Record<string, unknown> & { id: number }>('SELECT * FROM accelerators WHERE org_id = ? ORDER BY sort', orgId);
  const accTasks = db.all<{ accelerator_id: number }>('SELECT * FROM accelerator_tasks WHERE org_id = ? ORDER BY accelerator_id, sort', orgId);
  const acceleratorList = accelerators.map((a) => ({ ...a, tasks: accTasks.filter((t) => t.accelerator_id === a.id) }));
  const templates = db.all('SELECT * FROM templates WHERE org_id = ? ORDER BY id', orgId);
  const enquiries = db.all('SELECT * FROM enquiries WHERE org_id = ? ORDER BY id DESC', orgId);
  const reminders = db.all('SELECT * FROM reminders WHERE org_id = ? ORDER BY id DESC LIMIT 50', orgId);
  const imagingSamples = db.all<Record<string, unknown> & { metadata_json: string }>('SELECT * FROM imaging_samples WHERE org_id = ? ORDER BY id', orgId).map((s) => ({ ...s, metadata: parse<Record<string, unknown>>(s.metadata_json, {}) }));
  const imagingEvaluations = db.all('SELECT * FROM imaging_evaluations WHERE org_id = ? ORDER BY id DESC', orgId);
  const auditEvents = db.all('SELECT * FROM audit_events WHERE org_id = ? ORDER BY id DESC LIMIT 80', orgId);
  const analytics = getAnalytics(db, orgId);

  return {
    demo: true, generatedAt: new Date().toISOString(), dataLabel: 'SYNTHETIC DEMO DATA',
    org, hospitals, departments, staff, patients, appointments, tasks, inventory, equipment, facilities, documents,
    documentAccess, consents, notes, agents, agentRuns, savedReports, references, researchNotes, clinicalTopics, clinicalReviews,
    regulatoryProfiles, regulatoryItems, regulatoryEvidence, integrations, securityControls, securityIncidents,
    investorMilestones, accelerators: acceleratorList, templates, enquiries, reminders, imagingSamples, imagingEvaluations, auditEvents, analytics,
  };
}

export type BootstrapData = ReturnType<typeof getBootstrap>;
