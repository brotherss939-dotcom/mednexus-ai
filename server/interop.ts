import type { AppDb } from './db.ts';

/** Builds a FHIR R4 Bundle from synthetic demo rows. Local conformance artefact only; no external server was contacted. */
export function buildFhirBundle(db: AppDb, orgId: number) {
  const org = db.get<{ name_en: string }>('SELECT name_en FROM organizations WHERE id = ?', orgId);
  const patients = db.all<{ id: number; mrn: string; name_en: string; name_ar: string; gender: string; birth_year: number; preferred_language: string }>(
    'SELECT id, mrn, name_en, name_ar, gender, birth_year, preferred_language FROM patients WHERE org_id = ? AND is_synthetic = 1 ORDER BY id LIMIT 100', orgId,
  );
  const appts = db.all<{ id: number; patient_id: number | null; patient_name: string; department: string; appointment_date: string; appointment_time: string; status: string; type: string; hospital_id: number }>(
    'SELECT id, patient_id, patient_name, department, appointment_date, appointment_time, status, type, hospital_id FROM appointments WHERE org_id = ? ORDER BY id LIMIT 100', orgId,
  );
  const statusMap: Record<string, string> = { requested: 'proposed', confirmed: 'booked', completed: 'fulfilled', cancelled: 'cancelled' };
  const entries: unknown[] = [];
  entries.push({
    fullUrl: `urn:uuid:org-${orgId}`,
    resource: {
      resourceType: 'Organization', id: `org-${orgId}`, name: org?.name_en ?? 'Synthetic demo organisation',
      meta: { tag: [{ system: 'urn:mednexus:demo', code: 'SYNTHETIC-DEMO', display: 'Synthetic demonstration data — not a real record' }] },
    },
  });
  for (const p of patients) {
    entries.push({
      fullUrl: `urn:uuid:patient-${p.id}`,
      resource: {
        resourceType: 'Patient', id: `patient-${p.id}`,
        identifier: [{ system: 'urn:mednexus:synthetic-mrn', value: p.mrn }],
        active: true,
        name: [{ text: `${p.name_en} (SYNTHETIC DEMO)`, family: p.name_en.split(' ').slice(-1)[0], given: p.name_en.split(' ').slice(0, -1), use: 'usual' }],
        gender: p.gender === 'female' ? 'female' : 'male',
        birthDate: `${p.birth_year}-01-01`,
        communication: [{ language: { coding: [{ system: 'urn:ietf:bcp:47', code: p.preferred_language }] }, preferred: true }],
        meta: { tag: [{ system: 'urn:mednexus:demo', code: 'SYNTHETIC-DEMO', display: 'Synthetic demonstration data — not a real record' }] },
      },
    });
  }
  for (const a of appts) {
    const participants: unknown[] = [];
    if (a.patient_id) participants.push({ actor: { reference: `urn:uuid:patient-${a.patient_id}`, display: `${a.patient_name} (SYNTHETIC DEMO)` }, status: 'accepted' });
    entries.push({
      fullUrl: `urn:uuid:appointment-${a.id}`,
      resource: {
        resourceType: 'Appointment', id: `appointment-${a.id}`, status: statusMap[a.status] ?? 'proposed',
        description: `SYNTHETIC DEMO ${a.type} in ${a.department}`,
        start: `${a.appointment_date}T${a.appointment_time}:00+04:00`,
        created: new Date().toISOString(),
        participant: participants.length > 0 ? participants : [{ actor: { display: `${a.patient_name} (SYNTHETIC DEMO)` }, status: 'tentative' }],
        meta: { tag: [{ system: 'urn:mednexus:demo', code: 'SYNTHETIC-DEMO', display: 'Synthetic demonstration data — not a real record' }] },
      },
    });
  }
  return {
    resourceType: 'Bundle', id: `mednexus-synthetic-demo-${orgId}`, type: 'collection', timestamp: new Date().toISOString(),
    meta: { tag: [{ system: 'urn:mednexus:demo', code: 'SYNTHETIC-DEMO', display: 'Synthetic demonstration data — not a real record' }] },
    entry: entries,
  };
}

const hl7Escape = (s: string) => s.replace(/\\/g, '\\E\\').replace(/\|/g, '\\F\\').replace(/\^/g, '\\S\\').replace(/~/g, '\\R\\').replace(/&/g, '\\T\\').replace(/\r?\n/g, ' ');

/** Builds a synthetic HL7 v2.5.1 SIU^S12 message. No external interface was contacted. */
export function buildHl7Siu(db: AppDb, orgId: number, appointmentId: number): { message: string; segments: number } | null {
  const a = db.get<{ id: number; patient_name: string; mrn: string; department: string; appointment_date: string; appointment_time: string; status: string; type: string; hospital_id: number }>(
    'SELECT id, patient_name, mrn, department, appointment_date, appointment_time, status, type, hospital_id FROM appointments WHERE id = ? AND org_id = ?', appointmentId, orgId,
  );
  if (!a) return null;
  const hosp = db.get<{ name_en: string }>('SELECT name_en FROM hospitals WHERE id = ?', a.hospital_id);
  const ts = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const start = `${a.appointment_date.replace(/-/g, '')}${a.appointment_time.replace(':', '')}00`;
  const statusMap: Record<string, [string, string]> = {
    requested: ['A', 'Requested — synthetic demo'], confirmed: ['A', 'Booked — synthetic demo'], completed: ['C', 'Completed — synthetic demo'], cancelled: ['D', 'Cancelled — synthetic demo'],
  };
  const [schedStatus, note] = statusMap[a.status] ?? ['A', 'Synthetic demo'];
  const segments = [
    `MSH|^~\\&|MEDNEXUS_AI|SYNTHETIC_DEMO|${hl7Escape((hosp?.name_en ?? 'DEMO_HOSPITAL').toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 20))}|SYNTHETIC_DEMO|${ts}||SIU^S12^SIU_S12|SYN-${a.id}-${ts}|P|2.5.1`,
    `SCH|SYN-APT-${a.id}|||||||${hl7Escape(a.type.toUpperCase())}|||||||||||||||||||||||||${schedStatus}|${hl7Escape(note)}`,
    `TQ1|1||||||${start}|||||||30^minutes^UCUM`,
    `PID|1||${hl7Escape(a.mrn || `SYN-WALKIN-${a.id}`)}^^^SYNTHETIC_DEMO^MR||${hl7Escape(a.patient_name)}||||||||||||||||||||||||||||||||`,
    `PV1|1|O|SYNTHETIC_DEMO^^^^^SYNTHETIC|||||||||||||||||||||||||||||||||||||||||||||||||${ts}`,
    `RGS|1|A`,
    `AIS|1|A|${hl7Escape(a.department.toUpperCase())}|${start}||30^minutes^UCUM`,
  ];
  return { message: segments.join('\r') + '\r', segments: segments.length };
}
