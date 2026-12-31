import type { AppDb } from './db.ts';
import { insertRow } from './db.ts';
import { hashPassword } from './auth.ts';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const today = () => iso(new Date());
const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return iso(d);
};
const stamp = (offsetSeconds = 0) =>
  new Date(Date.now() + offsetSeconds * 1000).toISOString().slice(0, 19).replace('T', ' ');
const DEMO_PASSWORD = 'DemoOnly-2026!';

function seedUsers(db: AppDb, orgId: number, base: string) {
  const people: Array<[string, string, 'admin' | 'operations' | 'clinician' | 'viewer']> = [
    [`admin@${base}`, 'Demo Administrator', 'admin'],
    [`operations@${base}`, 'Demo Operations Lead', 'operations'],
    [`clinician@${base}`, 'Demo Clinician Reviewer', 'clinician'],
    [`viewer@${base}`, 'Demo Read-only Auditor', 'viewer'],
  ];
  const { hash, salt } = hashPassword(DEMO_PASSWORD);
  for (const [email, name, role] of people) {
    insertRow(db, 'users', { org_id: orgId, email, name, role, password_hash: hash, password_salt: salt });
  }
}

export function seedDatabase(db: AppDb): void {
  const now = today();
  db.exec('BEGIN');
  try {
    // ---------- Organisations & hospitals ----------
    const orgId = insertRow(db, 'organizations', {
      slug: 'mednexus-demo',
      name_en: 'Nexus Care Group (Synthetic Demonstration)',
      name_ar: 'مجموعة نيكسوس للرعاية (عرض تجريبي اصطناعي)',
      country_code: 'AE',
      currency: 'AED',
      timezone: 'Asia/Dubai',
      date_format: 'DD/MM/YYYY',
      data_region: 'Local demo instance — synthetic data only',
      is_demo: 1,
    });
    seedUsers(db, orgId, 'mednexus.demo');

    const hospitals = [
      { name_en: 'Nexus Care Dubai Hospital', name_ar: 'مستشفى نيكسوس للرعاية دبي', city: 'Dubai', country_code: 'AE', beds_total: 220, beds_occupied: 168 },
      { name_en: 'Nexus Care Abu Dhabi Medical Center', name_ar: 'مركز نيكسوس للرعاية الطبية أبوظبي', city: 'Abu Dhabi', country_code: 'AE', beds_total: 140, beds_occupied: 103 },
      { name_en: 'Nexus Care Riyadh Clinic', name_ar: 'عيادة نيكسوس للرعاية الرياض', city: 'Riyadh', country_code: 'SA', beds_total: 60, beds_occupied: 41 },
    ].map((h) => ({ ...h, org_id: orgId }));
    const hospitalIds = hospitals.map((h) => insertRow(db, 'hospitals', h));

    const deptDefs = [
      [0, 'Emergency', 'قسم الطوارئ', 'Emergency medicine', 'طب الطوارئ', 'Dr. Layla Al Mansoori', 24, 42, 1800000, 88, 91, 18, 84],
      [0, 'Intensive Care', 'العناية المركزة', 'Critical care', 'رعاية حرجة', 'Dr. Omar Al Hashimi', 16, 34, 2400000, 84, 93, 6, 81],
      [0, 'Internal Medicine', 'الباطنية', 'General internal medicine', 'باطنية عامة', 'Dr. Sara Al Balushi', 48, 38, 1500000, 80, 76, 24, 86],
      [0, 'Surgery', 'الجراحة', 'General surgery', 'جراحة عامة', 'Dr. Khalid Rahman', 32, 46, 2100000, 82, 79, 14, 83],
      [0, 'Pediatrics', 'طب الأطفال', 'Pediatric care', 'رعاية الأطفال', 'Dr. Noor Al Suwaidi', 24, 28, 900000, 86, 68, 16, 90],
      [0, 'Radiology', 'الأشعة', 'Diagnostic imaging', 'تصوير تشخيصي', 'Dr. Hassan Al Zarooni', 0, 18, 1100000, 77, 0, 32, 80],
      [1, 'Laboratory', 'المختبر', 'Clinical diagnostics', 'تحاليل تشخيصية', 'Dr. Mariam Al Kaabi', 0, 22, 800000, 79, 0, 22, 82],
      [0, 'Administration', 'الإدارة', 'Hospital administration', 'إدارة المستشفى', 'Ms. Aisha Al Nuaimi', 0, 25, 600000, 74, 0, 0, 78],
      [1, 'Outpatient Clinic', 'العيادات الخارجية', 'Ambulatory care', 'رعاية خارجية', 'Dr. Tariq Al Ameri', 0, 31, 700000, 83, 0, 19, 87],
      [2, 'Family Medicine', 'طب الأسرة', 'Primary care', 'رعاية أولية', 'Dr. Reem Al Qahtani', 0, 19, 450000, 81, 0, 15, 88],
    ] as const;
    const deptIds = deptDefs.map((d) =>
      insertRow(db, 'departments', {
        org_id: orgId, hospital_id: hospitalIds[d[0]], name_en: d[1], name_ar: d[2], specialty_en: d[3], specialty_ar: d[4],
        head_name: d[5], beds: d[6], staff_count: d[7], budget_usd: d[8], kpi_score: d[9], occupancy_pct: d[10], wait_minutes: d[11], satisfaction_pct: d[12],
      }),
    );

    const staffDefs = [
      [0, 0, 'Dr. Layla Al Mansoori', 'د. ليلى المنصوري', 'Consultant, Emergency Medicine', 'استشاري طب الطوارئ', 'layla.mansoori@demo.invalid', 'day'],
      [0, 1, 'Dr. Omar Al Hashimi', 'د. عمر الهاشمي', 'Consultant, Critical Care', 'استشاري رعاية حرجة', 'omar.hashimi@demo.invalid', 'day'],
      [0, 2, 'Dr. Sara Al Balushi', 'د. سارة البلوشي', 'Consultant, Internal Medicine', 'استشارية الباطنية', 'sara.balushi@demo.invalid', 'day'],
      [0, 3, 'Dr. Khalid Rahman', 'د. خالد رحمن', 'Consultant Surgeon', 'استشاري جراحة', 'khalid.rahman@demo.invalid', 'day'],
      [0, 4, 'Dr. Noor Al Suwaidi', 'د. نور السويدي', 'Consultant Pediatrician', 'استشارية أطفال', 'noor.suwaidi@demo.invalid', 'evening'],
      [0, 5, 'Dr. Hassan Al Zarooni', 'د. حسن الزرعوني', 'Consultant Radiologist', 'استشاري أشعة', 'hassan.zarooni@demo.invalid', 'day'],
      [1, 6, 'Dr. Mariam Al Kaabi', 'د. مريم الكعبي', 'Laboratory Director', 'مديرة المختبر', 'mariam.kaabi@demo.invalid', 'day'],
      [0, 7, 'Ms. Aisha Al Nuaimi', 'أ. عائشة النعيمي', 'Hospital Operations Manager', 'مديرة عمليات المستشفى', 'aisha.nuaimi@demo.invalid', 'day'],
      [1, 8, 'Dr. Tariq Al Ameri', 'د. طارق العامري', 'Family Medicine Consultant', 'استشاري طب الأسرة', 'tariq.ameri@demo.invalid', 'evening'],
      [2, 9, 'Dr. Reem Al Qahtani', 'د. ريم القحطاني', 'Primary Care Physician', 'طبيبة رعاية أولية', 'reem.qahtani@demo.invalid', 'day'],
      [0, 7, 'Mr. Youssef Karim', 'السيد يوسف كريم', 'Supply Chain Officer', 'مسؤول سلسلة التوريد', 'youssef.karim@demo.invalid', 'day'],
      [0, 0, 'Nurse Huda Salem', 'الممرضة هدى سالم', 'Charge Nurse', 'ممرضة مسؤولة', 'huda.salem@demo.invalid', 'night'],
    ] as const;
    staffDefs.forEach((s) =>
      insertRow(db, 'staff', {
        org_id: orgId, hospital_id: hospitalIds[s[0]], department_id: deptIds[s[1]], name_en: s[2], name_ar: s[3], role_en: s[4], role_ar: s[5], email: s[6], shift: s[7],
      }),
    );

    // ---------- Synthetic patients ----------
    const patientDefs = [
      ['SYN-0001', 'Layla Haddad', 'ليلى حداد', 'female', 1987, 'ar', 'granted'],
      ['SYN-0002', 'Omar Al Nuaimi', 'عمر النعيمي', 'male', 1975, 'ar', 'granted'],
      ['SYN-0003', 'Sara Al Balushi', 'سارة البلوشي', 'female', 1992, 'en', 'pending'],
      ['SYN-0004', 'Khalid Rahman', 'خالد رحمن', 'male', 1968, 'en', 'granted'],
      ['SYN-0005', 'Noor Al Suwaidi', 'نور السويدي', 'female', 1998, 'ar', 'withdrawn'],
      ['SYN-0006', 'Hassan Al Zarooni', 'حسن الزرعوني', 'male', 1981, 'ar', 'granted'],
      ['SYN-0007', 'Mariam Al Kaabi', 'مريم الكعبي', 'female', 1990, 'en', 'granted'],
      ['SYN-0008', 'Tariq Al Ameri', 'طارق العامري', 'male', 1979, 'ar', 'pending'],
    ] as const;
    const patientIds = patientDefs.map((p, i) =>
      insertRow(db, 'patients', {
        org_id: orgId, mrn: p[0], name_en: p[1], name_ar: p[2], gender: p[3], birth_year: p[4], nationality: 'Synthetic',
        phone: `SYN-PHONE-${String(i + 1).padStart(4, '0')}`, preferred_language: p[5], consent_status: p[6],
      }),
    );

    // ---------- Appointments ----------
    const apptDefs: Array<[number, number, string, number | null, string, string, string, string]> = [
      [-5, 9, '09:30', 0, 'consultation', 'demo_portal', 'completed', 'en'],
      [-3, 2, '11:00', 1, 'follow_up', 'phone', 'completed', 'ar'],
      [-2, 3, '08:45', 2, 'screening', 'walk_in', 'completed', 'en'],
      [-1, 4, '10:15', 3, 'follow_up', 'demo_portal', 'completed', 'ar'],
      [0, 2, '09:00', 0, 'consultation', 'demo_portal', 'confirmed', 'ar'],
      [0, 5, '10:30', 1, 'screening', 'phone', 'confirmed', 'en'],
      [0, 7, '13:00', null, 'consultation', 'walk_in', 'requested', 'ar'],
      [1, 2, '09:15', 2, 'follow_up', 'demo_portal', 'confirmed', 'en'],
      [1, 3, '11:30', 4, 'procedure', 'demo_portal', 'requested', 'ar'],
      [1, 8, '15:00', 5, 'consultation', 'phone', 'confirmed', 'ar'],
      [2, 9, '09:45', 6, 'consultation', 'demo_portal', 'requested', 'en'],
      [2, 4, '12:00', 7, 'follow_up', 'demo_portal', 'confirmed', 'ar'],
      [3, 2, '10:00', 0, 'follow_up', 'phone', 'confirmed', 'en'],
      [3, 6, '08:30', null, 'screening', 'demo_portal', 'requested', 'ar'],
      [4, 3, '13:30', 1, 'consultation', 'demo_portal', 'confirmed', 'ar'],
      [-4, 4, '14:00', 5, 'consultation', 'phone', 'cancelled', 'en'],
    ];
    for (const [offset, dept, time, pIdx, type, channel, status, locale] of apptDefs) {
      const patient = pIdx === null ? null : patientDefs[pIdx];
      insertRow(db, 'appointments', {
        org_id: orgId, hospital_id: hospitalIds[dept === 9 ? 2 : dept >= 6 && dept <= 8 ? 1 : 0],
        patient_id: pIdx === null ? null : patientIds[pIdx],
        patient_name: patient ? `${patient[1]} (${patient[0]})` : 'Walk-in request (Synthetic)',
        mrn: patient ? patient[0] : '',
        department: deptDefs[dept][1], department_ar: deptDefs[dept][2],
        appointment_date: addDays(now, offset), appointment_time: time, type, channel, status, locale,
        notes: 'Synthetic demonstration appointment. Not a real booking.',
      });
    }

    // ---------- Tasks, inventory, equipment, facilities ----------
    const taskDefs = [
      ['Fire safety drill — Dubai tower', 'تمرين السلامة من الحرائق — برج دبي', 'Facilities', 'high', 'open', 'Aisha Al Nuaimi', 3],
      ['Restock N95 respirators', 'إعادة تخزين أقنعة N95', 'Inventory', 'high', 'open', 'Youssef Karim', 1],
      ['Radiology backlog review', 'مراجعة قائمة انتظار الأشعة', 'Operations', 'medium', 'in_progress', 'Hassan Al Zarooni', 4],
      ['Update clinic reception roster', 'تحديث جدول استقبال العيادة', 'Staffing', 'medium', 'open', 'Tariq Al Ameri', 5],
      ['Validate discharge draft templates', 'التحقق من قوالب ملخص الخروج', 'Documentation', 'medium', 'in_progress', 'Sara Al Balushi', 2],
      ['Quarterly access review', 'المراجعة الربع سنوية للصلاحيات', 'Security', 'high', 'open', 'Demo Administrator', 7],
      ['Supplier delivery follow-up', 'متابعة تسليم المورد', 'Procurement', 'low', 'open', 'Youssef Karim', 6],
      ['Lab analyzer calibration record', 'سجل معايرة جهاز المختبر', 'Equipment', 'medium', 'done', 'Mariam Al Kaabi', -1],
    ] as const;
    taskDefs.forEach((t) =>
      insertRow(db, 'tasks', {
        org_id: orgId, hospital_id: hospitalIds[0], department: t[2], title_en: t[0], title_ar: t[1], category: t[2].toLowerCase(),
        priority: t[3], status: t[4], assignee: t[5], due_date: addDays(now, t[6]),
      }),
    );

    const invDefs = [
      ['INV-001', 'Surgical masks', 'كمامات جراحية', 'Consumables', 1200, 2000, 'units', 420],
      ['INV-002', 'N95 respirators', 'أقنعة تنفس N95', 'Consumables', 180, 300, 'units', 510],
      ['INV-003', 'IV cannulas', 'قسطرة وريدية', 'Consumables', 420, 400, 'units', 365],
      ['INV-004', 'Saline 500 ml', 'محلول ملحي 500 مل', 'Fluids', 260, 200, 'bags', 300],
      ['INV-005', 'Syringes 5 ml', 'محاقن 5 مل', 'Consumables', 900, 500, 'units', 600],
      ['INV-006', 'Nitrile gloves (M)', 'قفازات نتريل (وسط)', 'Consumables', 850, 1000, 'boxes', 480],
      ['INV-007', 'Blood collection tubes', 'أنابيب جمع الدم', 'Laboratory', 210, 300, 'units', 340],
      ['INV-008', 'Wheelchairs', 'كراسي متحركة', 'Equipment stores', 18, 10, 'units', 900],
      ['INV-009', 'Sterile gauze', 'شاش معقم', 'Consumables', 1600, 1200, 'packs', 540],
      ['INV-010', 'Alcohol swabs', 'مسحات كحولية', 'Consumables', 300, 500, 'boxes', 280],
    ] as const;
    invDefs.forEach((i) =>
      insertRow(db, 'inventory', {
        org_id: orgId, hospital_id: hospitalIds[0], item_code: i[0], name_en: i[1], name_ar: i[2], category: i[3],
        quantity: i[4], reorder_level: i[5], unit: i[6], expiry_date: addDays(now, i[7]), supplier: 'Synthetic Supplier Co.',
      }),
    );

    const equipDefs = [
      ['MRI Scanner 3T', 'جهاز رنين مغناطيسي 3 تسلا', 'Imaging', 'Radiology', 'operational', 78, -20],
      ['CT Scanner 128-slice', 'جهاز أشعة مقطعية 128 شريحة', 'Imaging', 'Radiology', 'operational', 82, -12],
      ['ICU Ventilator', 'جهاز تنفس للعناية المركزة', 'Critical care', 'Intensive Care', 'maintenance', 61, -2],
      ['Ultrasound System', 'جهاز موجات فوق صوتية', 'Imaging', 'Outpatient Clinic', 'operational', 69, -30],
      ['Laboratory Analyzer', 'جهاز تحليل المختبر', 'Laboratory', 'Laboratory', 'operational', 74, -8],
      ['Mobile X-Ray', 'جهاز أشعة سينية متنقل', 'Imaging', 'Emergency', 'offline', 0, -45],
      ['Infusion Pump', 'مضخة تسريب', 'Critical care', 'Surgery', 'operational', 57, -6],
      ['Dialysis Machine', 'جهاز غسيل الكلى', 'Renal care', 'Internal Medicine', 'operational', 66, -15],
    ] as const;
    equipDefs.forEach((e, idx) =>
      insertRow(db, 'equipment', {
        org_id: orgId, hospital_id: hospitalIds[0], name_en: e[0], name_ar: e[1], category: e[2], serial: `SYN-EQ-${String(idx + 1).padStart(3, '0')}`,
        department: e[3], status: e[4], utilization_pct: e[5], last_maintenance: addDays(now, e[6]),
      }),
    );

    const facilityDefs = [
      ['Main Reception', 'الاستقبال الرئيسي', 'Reception', 'Ground floor', 'operational', 620, -14, 'Synthetic facility record.'],
      ['Emergency Wing', 'جناح الطوارئ', 'Clinical wing', 'Ground floor — east', 'operational', 1450, -21, 'Capacity review due next month.'],
      ['Operating Theatre Suite', 'جناح غرف العمليات', 'Surgical suite', 'Second floor', 'operational', 980, -9, 'Six synthetic theatres.'],
      ['Central Laboratory', 'المختبر المركزي', 'Laboratory', 'First floor', 'operational', 540, -17, 'Sample flow reviewed.'],
      ['Radiology Suite', 'جناح الأشعة', 'Imaging', 'Basement level', 'maintenance', 760, -3, 'Cooling unit maintenance in progress.'],
    ] as const;
    facilityDefs.forEach((f) =>
      insertRow(db, 'facilities', {
        org_id: orgId, hospital_id: hospitalIds[0], name_en: f[0], name_ar: f[1], type: f[2], location: f[3], status: f[4], area_sqm: f[5], last_inspection: addDays(now, f[6]), notes: f[7],
      }),
    );

    // ---------- Documents, access history, consents ----------
    const docDefs = [
      [0, 'Synthetic consent form — SYN-0001', 'نموذج موافقة اصطناعي — SYN-0001', 'consent', 'synthetic://docs/consent-SYN-0001.pdf', 184],
      [1, 'Synthetic referral letter — SYN-0002', 'خطاب إحالة اصطناعي — SYN-0002', 'referral', 'synthetic://docs/referral-SYN-0002.pdf', 212],
      [2, 'Synthetic discharge draft — SYN-0003', 'مسودة خروج اصطناعية — SYN-0003', 'discharge_draft', 'synthetic://docs/discharge-SYN-0003.pdf', 264],
      [3, 'Synthetic laboratory report — SYN-0004', 'تقرير مختبر اصطناعي — SYN-0004', 'lab_report', 'synthetic://docs/lab-SYN-0004.pdf', 148],
      [4, 'Synthetic imaging metadata cover sheet', 'غلاف بيانات وصفية للتصوير الاصطناعي', 'imaging_metadata', 'synthetic://docs/imaging-cover-PH-CT-001.pdf', 96],
      [5, 'Synthetic insurance claim — SYN-0006', 'مطالبة تأمين اصطناعية — SYN-0006', 'insurance_claim', 'synthetic://docs/claim-SYN-0006.pdf', 310],
      [null, 'Synthetic records retention policy', 'سياسة الاحتفاظ بالسجلات الاصطناعية', 'policy', 'synthetic://docs/retention-policy.pdf', 420],
      [null, 'Synthetic consent management procedure', 'إجراء إدارة الموافقات الاصطناعي', 'policy', 'synthetic://docs/consent-procedure.pdf', 356],
      [6, 'Synthetic administrative referral — SYN-0007', 'إحالة إدارية اصطناعية — SYN-0007', 'referral', 'synthetic://docs/referral-SYN-0007.pdf', 198],
      [7, 'Synthetic appointment summary — SYN-0008', 'ملخص موعد اصطناعي — SYN-0008', 'administrative', 'synthetic://docs/appointment-SYN-0008.pdf', 88],
    ] as const;
    const docIds = docDefs.map((d) =>
      insertRow(db, 'documents', {
        org_id: orgId, patient_id: d[0] === null ? null : patientIds[d[0]], title: d[1], title_ar: d[2], category: d[3], storage_ref: d[4], size_kb: d[5], sensitivity: 'confidential',
      }),
    );
    const accessActors: Array<[string, string, string]> = [
      ['Demo Clinician Reviewer', 'viewed', 'Care coordination review'],
      ['Demo Records Officer', 'indexed', 'Document indexing workflow'],
      ['Demo Operations Lead', 'viewed', 'Administrative follow-up'],
      ['Demo Clinician Reviewer', 'downloaded_demo', 'Draft review (synthetic export)'],
    ];
    docIds.forEach((id, i) => {
      const a = accessActors[i % accessActors.length];
      insertRow(db, 'document_access', {
        org_id: orgId, document_id: id, accessed_by: a[0], action: a[1], purpose: a[2], accessed_at: stamp(-(i + 1) * 3600),
      });
    });

    const consentPurposes = ['data_processing', 'appointment_communications'];
    patientDefs.forEach((p, i) => {
      consentPurposes.forEach((purpose, j) => {
        const status = j === 1 && i === 2 ? 'pending' : p[6];
        insertRow(db, 'consents', {
          org_id: orgId, patient_id: patientIds[i], purpose, status,
          granted_at: status === 'granted' ? stamp(-86400 * (10 + i + j)) : null,
          expires_at: status === 'granted' ? addDays(now, 365) : null,
          notes: 'Synthetic consent record for demonstration only.',
        });
      });
    });

    // ---------- Seeded documentation drafts ----------
    const seedNote = (
      kind: 'soap' | 'discharge', title: string, encounter: string, status: 'draft' | 'approved', content: Record<string, string>,
      approvedBy: string | null,
    ) => {
      const nid = insertRow(db, 'notes', {
        org_id: orgId, patient_id: patientIds[0], kind, title, encounter_ref: encounter, status, current_version: 1,
        created_by: 'Deterministic demo documentation workflow', approved_by: approvedBy, approved_at: approvedBy ? stamp(-7200) : null,
      });
      insertRow(db, 'note_versions', {
        org_id: orgId, note_id: nid, version: 1, content_json: JSON.stringify(content), change_reason: 'seed_draft_generated', created_by: 'system', created_at: stamp(-9000),
      });
    };
    seedNote('soap', 'SYNTHETIC DEMO — SOAP draft (sample)', 'ENC-SYN-1001', 'approved', {
      subjective: 'SYNTHETIC DEMONSTRATION TEXT. Adult synthetic patient reports two days of mild throat discomfort and nasal congestion. No shortness of breath reported. This is not a real encounter.',
      objective: 'Synthetic values for workflow testing: temperature 37.4 C, pulse 78/min, blood pressure 122/78 mmHg, oxygen saturation 98% on room air.',
      assessment: 'Synthetic demonstration summary: uncomplicated upper respiratory symptoms. This text is not a diagnosis and must not guide care.',
      plan: 'Synthetic plan: rest and fluids; review if symptoms worsen. A qualified clinician must review any real-world documentation.',
    }, 'Demo Clinician Reviewer (synthetic demo)');
    seedNote('discharge', 'SYNTHETIC DEMO — Discharge summary draft (sample)', 'ENC-SYN-1002', 'draft', {
      summary: 'SYNTHETIC DEMONSTRATION TEXT. Short synthetic stay after an administrative observation workflow. This is not a real patient record.',
      course: 'Synthetic course: observations recorded for demonstration. No real clinical course is described.',
      medications: 'No real medication list. Demonstration field only.',
      followUp: 'Synthetic follow-up instruction: confirm appointment with the clinic. Clinician approval is required.',
      dischargeConditions: 'Draft only. Not a discharge authorization or medical advice.',
    }, null);

    // ---------- Synthetic operational metrics ----------
    const metricDefs: Array<[string, number, number, number]> = [
      ['bed_occupancy_pct', 70, 0.12, 5],
      ['opd_visits', 200, 0.3, 16],
      ['inpatient_admissions', 38, 0.06, 4],
      ['equipment_utilization_pct', 66, 0.08, 5],
      ['appointments_total', 120, 0.22, 12],
      ['appointments_completed', 104, 0.2, 11],
      ['no_show_rate', 11, -0.015, 2.2],
    ];
    const hospitalFactors = [1, 0.68, 0.3];
    hospitalFactors.forEach((factor, h) => {
      for (let d = 44; d >= 0; d--) {
        const dayIndex = 44 - d;
        for (const [key, base, trend, amplitude] of metricDefs) {
          const wave =
            Math.sin((dayIndex + 1) * (h + 2) * 0.63) * amplitude * 0.55 +
            Math.cos((dayIndex + 3) * (h + 1) * 0.29) * amplitude * 0.3;
          let value = base * factor + trend * dayIndex + (h === 0 ? 0 : wave * 0.7);
          if (key === 'no_show_rate') value = Math.max(3, value + wave * 0.2);
          if (key === 'bed_occupancy_pct') value = Math.min(96, Math.max(35, value));
          if (key === 'equipment_utilization_pct') value = Math.min(95, Math.max(30, value));
          if (key === 'appointments_completed') {
            const total = metricDefs[4];
            value = Math.min(value, base * factor + total[1] * 0.22 * dayIndex + amplitude * factor);
          }
          insertRow(db, 'operational_metrics', {
            org_id: orgId, hospital_id: hospitalIds[h], metric_date: addDays(now, -d), metric_key: key, value: Math.round(value * 10) / 10, synthetic: 1,
          });
        }
      }
    });

    // ---------- Agents ----------
    const agentDefs: Array<[string, string, string, string, string, string, string, string, number]> = [
      ['appointment', 'Appointment Agent', 'وكيل المواعيد', 'Confirms a requested synthetic appointment when a free slot exists.', 'يؤكد طلب موعد اصطناعي عندما تتوفر فترة متاحة.', 'New appointment request or manual run', 'طلب موعد جديد أو تشغيل يدوي', 'appointments:read,appointments:confirm', 0],
      ['routing', 'Task Routing Agent', 'وكيل توجيه المهام', 'Assigns an administrative task to the right synthetic department queue.', 'يعيّن مهمة إدارية لقائمة القسم الاصطناعي المناسب.', 'New untriaged administrative task', 'مهمة إدارية جديدة غير مصنفة', 'tasks:read,tasks:route', 0],
      ['documentation', 'Documentation Agent', 'وكيل التوثيق', 'Drafts a structured note from a synthetic consultation transcript. Requires clinician approval.', 'يصيغ مسودة منظمة من نص استشارة اصطناعي. يتطلب موافقة طبيب.', 'Manual run with synthetic transcript', 'تشغيل يدوي بنص استشارة اصطناعي', 'notes:draft,notes:submit_review', 1],
      ['inventory', 'Inventory Alert Agent', 'وكيل تنبيهات المخزون', 'Finds stock below reorder level and drafts a purchase request for manager approval.', 'يكتشف المخزون تحت حد إعادة الطلب ويصيغ طلب شراء لموافقة المدير.', 'Stock check or manual run', 'فحص المخزون أو تشغيل يدوي', 'inventory:read,purchase_requests:draft', 1],
      ['reporting', 'Operational Reporting Agent', 'وكيل التقارير التشغيلية', 'Calculates KPIs from synthetic metrics and saves a report.', 'يحسب مؤشرات الأداء من بيانات اصطناعية ويحفظ تقريراً.', 'Manual run or reporting schedule trigger', 'تشغيل يدوي أو جدولة تقارير', 'metrics:read,reports:write', 0],
      ['research', 'Research Assistance Agent', 'وكيل مساعدة الأبحاث', 'Searches the curated reference index and returns attributed matches only.', 'يبحث في فهرس المراجع المنسقة ويعيد النتائج مع المصادر فقط.', 'Manual run with a research question', 'تشغيل يدوي بسؤال بحثي', 'references:read', 0],
      ['compliance', 'Compliance Reminder Agent', 'وكيل تذكير الامتثال', 'Finds regulatory items without verified evidence and creates follow-up tasks.', 'يكتشف بنود الامتثال بلا أدلة موثقة وينشئ مهام متابعة.', 'Manual run or periodic check', 'تشغيل يدوي أو فحص دوري', 'regulatory:read,tasks:create', 1],
      ['security', 'Security Monitoring Agent', 'وكيل مراقبة الأمن', 'Reviews audit events and open incidents for simple anomalies and writes a summary.', 'يراجع أحداث التدقيق والحوادث المفتوحة ويكتب ملخصاً.', 'Manual run or periodic check', 'تشغيل يدوي أو فحص دوري', 'audit:read,incidents:read', 1],
    ];
    agentDefs.forEach((a) =>
      insertRow(db, 'agents', {
        org_id: orgId, agent_key: a[0], name_en: a[1], name_ar: a[2], description_en: a[3], description_ar: a[4], trigger_en: a[5], trigger_ar: a[6],
        permissions: a[7], requires_approval: a[8],
      }),
    );

    // ---------- Curated research references (real public sources, not invented studies) ----------
    const refs: Array<Record<string, unknown>> = [
      { citation_key: 'who_ai_health_2021', title: 'Ethics and governance of artificial intelligence for health: WHO guidance', authors: 'World Health Organization', source: 'WHO Guidance', year: 2021, url: 'https://www.who.int/publications/i/item/9789240029200', category: 'Governance guidance', summary_en: 'WHO guidance on the ethics and governance of AI for health. It sets out principles including autonomy, safety, transparency, accountability, equity and sustainability, and discusses enabling environments and governance.', summary_ar: 'إرشادات منظمة الصحة العالمية حول أخلاقيات وحوكمة الذكاء الاصطناعي في الصحة. تتضمن مبادئ الاستقلالية والسلامة والشفافية والمساءلة والإنصاف والاستدامة، وتناقش البيئات التمكينية والحوكمة.', tags: 'governance,ethics,who' },
      { citation_key: 'who_ai_reg_2023', title: 'Regulatory considerations on artificial intelligence for health', authors: 'World Health Organization', source: 'WHO', year: 2023, url: 'https://www.who.int/publications/i/item/9789240078871', category: 'Regulatory guidance', summary_en: 'WHO publication that examines regulatory considerations for AI in health, including governance, data, model development, verification and lifecycle oversight.', summary_ar: 'منشور لمنظمة الصحة العالمية يستعرض الاعتبارات التنظيمية للذكاء الاصطناعي في الصحة، بما فيها الحوكمة والبيانات وتطوير النماذج والتحقق والرقابة على دورة الحياة.', tags: 'regulation,governance,who' },
      { citation_key: 'fda_cds_2022', title: 'Clinical Decision Support Software: Guidance for Industry and Food and Drug Administration Staff', authors: 'U.S. Food and Drug Administration', source: 'FDA Guidance', year: 2022, url: 'https://www.fda.gov/regulatory-information/search-fda-guidance-documents/clinical-decision-support-software', category: 'Regulatory guidance', summary_en: 'FDA guidance describing its approach to clinical decision support software, including four criteria for CDS functions that are not regulated as medical devices. It is a U.S. document and is not a Gulf authorization.', summary_ar: 'إرشاد من إدارة الغذاء والدواء الأمريكية يصف نهجها تجاه برمجيات دعم القرار السريري، بما فيه أربعة معايير لوظائف لا تنظم كأجهزة طبية. هو وثيقة أمريكية وليس ترخيصاً خليجياً.', tags: 'cds,regulation,fda' },
      { citation_key: 'imdrf_samd_2017', title: 'Software as a Medical Device (SaMD): Clinical Evaluation', authors: 'International Medical Device Regulators Forum', source: 'IMDRF/SaMD WG/N41FINAL:2017', year: 2017, url: 'https://www.imdrf.org/documents/software-medical-device-samd-clinical-evaluation', category: 'International framework', summary_en: 'IMDRF framework for clinical evaluation of software as a medical device. It covers valid clinical association, analytical validation and clinical validation.', summary_ar: 'إطار المنتدى الدولي لجهات تنظيم الأجهزة الطبية للتقييم السريري للبرمجيات كجهاز طبي. يشمل الارتباط السريري الصحيح والتحقق التحليلي والتحقق السريري.', tags: 'samd,clinical-evaluation,imdrf' },
      { citation_key: 'hl7_fhir_r4', title: 'HL7 FHIR Release 4 (R4)', authors: 'HL7 International', source: 'HL7 Standard', year: 2019, url: 'https://hl7.org/fhir/R4/', category: 'Interoperability standard', summary_en: 'HL7 Fast Healthcare Interoperability Resources, Release 4: a standard for exchanging healthcare information electronically using modular resources and RESTful interfaces.', summary_ar: 'معيار HL7 لموارد التشغيل البيني السريع في الرعاية الصحية، الإصدار الرابع: معيار لتبادل معلومات الرعاية الصحية إلكترونياً باستخدام موارد معيارية وواجهات REST.', tags: 'fhir,hl7,interoperability' },
      { citation_key: 'dicom_ps31', title: 'DICOM PS3.1: Introduction and Overview', authors: 'National Electrical Manufacturers Association (NEMA)', source: 'DICOM Standard', year: 2024, url: 'https://www.dicomstandard.org/using', category: 'Imaging standard', summary_en: 'Overview of the DICOM standard for communicating and managing medical imaging information. The standard is maintained and updated; check the current edition.', summary_ar: 'نظرة عامة على معيار DICOM لتبادل وإدارة معلومات التصوير الطبي. يتم تحديث المعيار باستمرار؛ تحقق من الإصدار الحالي.', tags: 'dicom,imaging,interoperability' },
      { citation_key: 'who_digital_health_2021', title: 'Global strategy on digital health 2020–2025', authors: 'World Health Organization', source: 'WHO', year: 2021, url: 'https://www.who.int/publications/i/item/9789240020924', category: 'Health system strategy', summary_en: 'WHO global strategy on digital health. It outlines strategic objectives for digital health systems and calls for governance, people-centred design and evidence-informed adoption.', summary_ar: 'الاستراتيجية العالمية لمنظمة الصحة العالمية للصحة الرقمية. تحدد أهدافاً استراتيجية للأنظمة الصحية الرقمية وتدعو إلى الحوكمة والتصميم المتمحور حول الإنسان والتبني القائم على الأدلة.', tags: 'digital-health,strategy,who' },
    ];
    const refIds: Record<string, number> = {};
    for (const r of refs) refIds[r.citation_key as string] = insertRow(db, 'research_references', { ...r, org_id: orgId });

    const topics = [
      ['documentation_oversight', 'Human oversight for AI-assisted documentation', 'الإشراف البشري على التوثيق المدعوم بالذكاء الاصطناعي', 'Research topic: how clinician review, version history and approval gates can support the safe use of draft documentation. This workspace produces no patient-specific recommendations.', 'موضوع بحثي: كيف يمكن لمراجعة الطبيب وسجل الإصدارات وبوابات الموافقة أن تدعم الاستخدام الآمن لمسودات التوثيق. لا تنتج هذه المساحة أي توصيات خاصة بمريض.', 'who_ai_health_2021,fda_cds_2022,imdrf_samd_2017'],
      ['cds_evidence_review', 'Evidence review for clinical decision support', 'مراجعة الأدلة لدعم القرار السريري', 'Research topic: which governance and evidence questions should be answered before clinical decision support is considered for real care. No clinical recommendations are generated.', 'موضوع بحثي: ما أسئلة الحوكمة والأدلة التي يجب الإجابة عنها قبل التفكير في استخدام دعم القرار السريري في الرعاية الفعلية. لا يتم توليد توصيات سريرية.', 'who_ai_health_2021,fda_cds_2022'],
      ['samd_clinical_evaluation', 'SaMD clinical evaluation building blocks', 'مكونات التقييم السريري للبرمجيات الطبية', 'Research topic: intended use, valid clinical association, analytical validation and clinical validation as described in the IMDRF framework. No validation has been performed for MEDNEXUS modules.', 'موضوع بحثي: الاستخدام المقصود والارتباط السريري الصحيح والتحقق التحليلي والتحقق السريري كما يصفها إطار IMDRF. لم يتم إجراء أي تحقق لوحدات ميدنكسوس.', 'imdrf_samd_2017,who_ai_reg_2023'],
      ['imaging_ai_governance', 'Governance of AI in medical imaging research', 'حوكمة الذكاء الاصطناعي في أبحاث التصوير الطبي', 'Research topic: dataset provenance, DICOM workflow, model documentation and lifecycle oversight for imaging research. The synthetic phantoms are not patient images.', 'موضوع بحثي: مصدر البيانات وسير عمل DICOM وتوثيق النموذج والرقابة على دورة الحياة في أبحاث التصوير. الأشباح الاصطناعية ليست صور مرضى.', 'dicom_ps31,who_ai_reg_2023,imdrf_samd_2017'],
    ] as const;
    for (const t of topics) {
      insertRow(db, 'clinical_topics', { org_id: orgId, topic_key: t[0], title_en: t[1], title_ar: t[2], summary_en: t[3], summary_ar: t[4], reference_keys: t[5], restricted: 1 });
    }

    // ---------- Regulatory workspaces ----------
    const countries = [
      { code: 'AE', en: 'United Arab Emirates', ar: 'الإمارات العربية المتحدة', authorities: [
        ['Emirates Drug Establishment (EDE)', 'مؤسسة الإمارات للأدوية'], ['Department of Health – Abu Dhabi', 'دائرة الصحة – أبوظبي'], ['Dubai Health Authority (DHA)', 'هيئة الصحة بدبي'],
        ['Federal Law No. 2 of 2019 on the Use of ICT in Health Fields', 'القانون الاتحادي رقم (2) لسنة 2019 بشأن استخدام تكنولوجيا المعلومات والاتصالات في المجالات الصحية'], ['Federal Decree-Law No. 45 of 2021 on Personal Data Protection', 'المرسوم بقانون اتحادي رقم (45) لسنة 2021 بشأن حماية البيانات الشخصية']],
      },
      { code: 'SA', en: 'Saudi Arabia', ar: 'المملكة العربية السعودية', authorities: [
        ['Saudi Food and Drug Authority (SFDA)', 'الهيئة العامة للغذاء والدواء'], ['Medical device software classification and marketing authorization requirements', 'تصنيف برمجيات الأجهزة الطبية ومتطلبات الترخيص التسويقي'],
        ['Saudi Personal Data Protection Law (PDPL)', 'نظام حماية البيانات الشخصية'], ['National Cybersecurity Authority controls (NCA ECC)', 'الضوابط الأساسية للأمن السيبراني للهيئة الوطنية للأمن السيبراني']],
      },
      { code: 'QA', en: 'Qatar', ar: 'قطر', authorities: [
        ['Ministry of Public Health', 'وزارة الصحة العامة'], ['Applicable medical-device licensing requirements', 'متطلبات ترخيص الأجهزة الطبية المعمول بها'], ['Law No. 13 of 2016 on Personal Data Privacy', 'القانون رقم (13) لسنة 2016 بشأن حماية خصوصية البيانات الشخصية']],
      },
      { code: 'BH', en: 'Bahrain', ar: 'البحرين', authorities: [
        ['National Health Regulatory Authority (NHRA)', 'الهيئة الوطنية لتنظيم المهن والخدمات الصحية'], ['Medical-device registration requirements', 'متطلبات تسجيل الأجهزة الطبية'], ['Personal Data Protection Law No. 30 of 2018', 'قانون حماية البيانات الشخصية رقم (30) لسنة 2018']],
      },
      { code: 'OM', en: 'Oman', ar: 'عُمان', authorities: [
        ['Ministry of Health — Drug Safety Center', 'وزارة الصحة — مركز سلامة الأدوية'], ['Medical-device registration requirements', 'متطلبات تسجيل الأجهزة الطبية'], ['Royal Decree 6/2022 (Personal Data Protection Law)', 'المرسوم السلطاني رقم 6/2022 (قانون حماية البيانات الشخصية)'], ['Applicable health-data processing permits', 'تصاريح معالجة البيانات الصحية المعمول بها']],
      },
      { code: 'KW', en: 'Kuwait', ar: 'الكويت', authorities: [
        ['Ministry of Health', 'وزارة الصحة'], ['Applicable medical-device requirements', 'متطلبات الأجهزة الطبية المعمول بها'], ['Data protection and cybersecurity review', 'مراجعة حماية البيانات والأمن السيبراني']] },
    ] as const;
    const regItems = [
      ['intended_use', 'Document intended use and claims', 'توثيق الاستخدام المقصود والادعاءات'],
      ['classification', 'Assess medical device software classification', 'تقييم تصنيف برمجيات الجهاز الطبي'],
      ['authority', 'Map applicable authority and submission route', 'تحديد الجهة المختصة ومسار التقديم'],
      ['local_representative', 'Confirm local representative requirement', 'تأكيد متطلب الممثل المحلي'],
      ['documentation', 'Prepare technical and quality documentation', 'إعداد الوثائق الفنية ووثائق الجودة'],
      ['clinical_evidence', 'Define clinical evidence requirements', 'تحديد متطلبات الأدلة السريرية'],
      ['data_protection', 'Complete data protection checklist', 'إكمال قائمة تحقق حماية البيانات'],
      ['application_status', 'Confirm application route and current status', 'تأكيد مسار الطلب والحالة الحالية'],
      ['open_questions', 'Record open questions and consultant feedback', 'تسجيل الأسئلة المفتوحة وملاحظات المستشار'],
    ] as const;
    for (const c of countries) {
      insertRow(db, 'regulatory_profiles', {
        org_id: orgId, country_code: c.code, country_en: c.en, country_ar: c.ar,
        authorities_json: JSON.stringify(c.authorities.map(([en, ar]) => ({ en, ar }))),
        status: 'assessment',
        intended_use: 'Administrative hospital operations, supervised documentation drafts and operational analytics. Clinical and imaging modules remain research demonstrations and are not offered for clinical care.',
        classification: 'Not determined. To be confirmed by a qualified local regulatory consultant. Not classified, cleared or approved in any market.',
        local_representative: 'Not appointed. Assess the requirement with a local regulatory consultant.',
        open_questions: '1. Does the current scope fall under medical device software rules in this country?\n2. Which authority is the primary route for administrative hospital software?\n3. What local data residency or processing permit applies?\n4. What evidence will the authority expect for documentation and analytics features?',
        consultant_name: '', consultant_notes: '', data_location: 'Not selected. Local demo holds synthetic data only.',
      });
      regItems.forEach((item, idx) => {
        insertRow(db, 'regulatory_items', {
          org_id: orgId, country_code: c.code, category: item[0], title_en: item[1], title_ar: item[2], status: 'pending', sort: idx + 1,
        });
      });
    }

    // ---------- Templates, enquiries, reminders ----------
    const templates: Array<[string, string, string, string, string, string, string, string]> = [
      ['appointment_confirmation', 'sms', 'Appointment confirmation', 'تأكيد الموعد', '', '',
        'Hello {patient}, your SYNTHETIC DEMO appointment in {department} at {hospital} is confirmed for {date} at {time}. Reference: {ref}. Reply to reach a human coordinator.',
        'مرحباً {patient}، تم تأكيد موعدك التجريبي الاصطناعي في {department} بمستشفى {hospital} بتاريخ {date} الساعة {time}. المرجع: {ref}. أجب للتواصل مع منسق بشري.'],
      ['appointment_reminder', 'sms', 'Appointment reminder', 'تذكير بالموعد', '', '',
        'Reminder (SYNTHETIC DEMO): {patient}, you have an appointment in {department} at {hospital} on {date} at {time}. Reply HUMAN to speak with a coordinator.',
        'تذكير (عرض اصطناعي): {patient}، لديك موعد في {department} بمستشفى {hospital} بتاريخ {date} الساعة {time}. أرسل كلمة HUMAN للتحدث مع منسق.'],
      ['booking_received', 'email', 'Booking request received', 'تم استلام طلب الحجز', 'We received your SYNTHETIC DEMO booking request', 'استلمنا طلب الحجز في العرض الاصطناعي',
        'Hello {patient}, we received your request for {department} at {hospital}. Preferred date: {date}, time: {time}. Status: REQUESTED. A coordinator will confirm it. Reference: {ref}.',
        'مرحباً {patient}، استلمنا طلبك لقسم {department} في {hospital}. التاريخ المفضل: {date}، الوقت: {time}. الحالة: مطلوب. سيؤكده المنسق. المرجع: {ref}.'],
      ['human_escalation', 'email', 'Enquiry escalated to a human coordinator', 'تم تصعيد الاستفسار إلى منسق بشري', 'Your enquiry needs a human coordinator (SYNTHETIC DEMO)', 'استفسارك يحتاج إلى منسق بشري (عرض اصطناعي)',
        'Hello {patient}, your enquiry has been marked for human follow-up. No automated reply will be sent. Reference: {ref}.',
        'مرحباً {patient}، تم تحديد استفسارك للمتابعة البشرية. لن يتم إرسال رد آلي. المرجع: {ref}.'],
    ];
    for (const t of templates) {
      insertRow(db, 'templates', { org_id: orgId, template_key: t[0], channel: t[1], name_en: t[2], name_ar: t[3], subject_en: t[4], subject_ar: t[5], body_en: t[6], body_ar: t[7] });
    }
    insertRow(db, 'enquiries', {
      org_id: orgId, patient_name: 'Synthetic Enquiry A', phone: 'SYN-PHONE-9001', email: 'synthetic.enquiry@demo.invalid',
      subject: 'Appointment rescheduling question', message: 'Synthetic demo enquiry: can I move my appointment to the following week?', language: 'en', status: 'new',
    });
    insertRow(db, 'enquiries', {
      org_id: orgId, patient_name: 'استفسار اصطناعي ب', phone: 'SYN-PHONE-9002', email: 'synthetic.ar@demo.invalid',
      subject: 'استفسار عن موعد', message: 'استفسار تجريبي اصطناعي: هل يمكن تغيير موعدي إلى الأسبوع القادم؟', language: 'ar', status: 'escalated', assigned_to: 'Demo Operations Lead',
    });

    // ---------- Integration configuration (no external connection claimed) ----------
    const integrationDefs: Array<[string, string, string]> = [
      ['fhir', 'FHIR R4 hospital interface', 'No external endpoint configured. Local synthetic Bundle export is available.'],
      ['hl7v2', 'HL7 v2 scheduling interface (SIU)', 'No external endpoint configured. Local synthetic message generator is available.'],
      ['dicom', 'DICOM archive / PACS', 'No PACS connected. Architecture and synthetic phantom workspace only.'],
      ['rest', 'Hospital information system API', 'No hospital system connected. Public demo never connects to patient systems.'],
    ];
    for (const i of integrationDefs) {
      insertRow(db, 'integrations', { org_id: orgId, kind: i[0], name: i[1], status: 'not_connected', notes: i[2] });
    }

    // ---------- Security self-assessment register (not a certification) ----------
    const controls: Array<[string, string, string, string, string, string, string, string]> = [
      ['password_hashing', 'Password hashing with scrypt and per-user salt', 'تجزئة كلمات المرور باستخدام scrypt وملح لكل مستخدم', 'Identity', 'implemented', 'Backend lead', 'Covered by automated auth tests', 'Enterprise demo accounts only.'],
      ['rbac', 'Role-based access control on enterprise API', 'التحكم في الوصول حسب الدور لواجهة المؤسسات', 'Access', 'implemented', 'Backend lead', 'Covered by automated RBAC tests', 'Roles: admin, operations, clinician, viewer.'],
      ['tenant_isolation', 'Organisation-scoped queries and cross-tenant denial', 'عزل بيانات المؤسسات ومنع الوصول بين المستأجرين', 'Access', 'implemented', 'Backend lead', 'Covered by automated tenant-isolation tests', 'Every enterprise query filters by org_id from the signed token.'],
      ['parameterized_sql', 'Parameterised SQL statements', 'عبارات SQL ذات معاملات', 'Application', 'implemented', 'Backend lead', 'Code review plus API tests with quote characters', 'No string-built SQL from request values.'],
      ['input_validation', 'Input validation and payload limits on mutation endpoints', 'التحقق من المدخلات وحدود حجم الطلب', 'Application', 'implemented', 'Backend lead', 'Covered by automated validation tests', 'Fastify JSON schema validation and size limits.'],
      ['rate_limiting', 'API rate limiting', 'تحديد معدل طلبات الواجهة', 'Application', 'implemented', 'Backend lead', 'Covered by automated rate-limit test', 'Global and stricter login limits.'],
      ['security_headers', 'Security headers (CSP, nosniff, frame denial)', 'ترويسات أمان (CSP، nosniff، منع التأطير)', 'Application', 'implemented', 'Backend lead', 'Covered by automated header test', 'Helmet with a local-only content policy.'],
      ['audit_logging', 'Audit logging for sensitive actions', 'تسجيل تدقيق للإجراءات الحساسة', 'Monitoring', 'implemented', 'Operations lead', 'Covered by automated audit test', 'Audit page shows real events from this database.'],
      ['no_frontend_secrets', 'No server secrets in frontend bundle', 'لا أسرار للخادم في حزمة الواجهة', 'Application', 'implemented', 'Frontend lead', 'Automated source scan', 'Frontend receives only VITE_* public values.'],
      ['synthetic_public_demo', 'Public demo restricted to synthetic data', 'العرض العام مقتصر على بيانات اصطناعية', 'Data', 'implemented', 'Product lead', 'Automated synthetic-flag test', 'Public routes always use the demo organisation.'],
      ['tls', 'HTTPS/TLS at reverse proxy', 'HTTPS/TLS على الخادم العكسي', 'Infrastructure', 'pending', 'DevOps', 'Not configured in local demo', 'Local demo runs over HTTP. Terminate TLS in front of the API in production.'],
      ['encryption_at_rest', 'Disk encryption and encrypted backups', 'تشفير القرص والنسخ الاحتياطية', 'Infrastructure', 'pending', 'DevOps', 'Not configured in local demo', 'Use encrypted managed disks and encrypted backup storage in production.'],
      ['pen_test', 'Independent penetration test', 'اختبار اختراق مستقل', 'Assurance', 'pending', 'Security lead', 'Not performed', 'No independent security certification or audit is claimed.'],
      ['backup_drill', 'Backup automation and restore drill', 'أتمتة النسخ الاحتياطي واختبار الاستعادة', 'Resilience', 'pending', 'DevOps', 'Procedure documented, not drilled', 'See docs/DEPLOYMENT.md.'],
      ['incident_exercise', 'Incident response tabletop exercise', 'تمرين محاكاة الاستجابة للحوادث', 'Resilience', 'pending', 'Security lead', 'Not performed', 'Incident register is functional but untested in a live exercise.'],
    ];
    for (const c of controls) {
      insertRow(db, 'security_controls', {
        org_id: orgId, control_key: c[0], title_en: c[1], title_ar: c[2], category: c[3], status: c[4], owner: c[5],
        last_test_date: c[4] === 'implemented' ? now : null, evidence: c[6], notes: c[7],
      });
    }

    // ---------- Investor milestones ----------
    const milestones: Array<[string, string, string, string, string, string, string]> = [
      ['Working bilingual MVP with 18 pages and ten module workspaces', 'منتج أولي ثنائي اللغة يعمل بـ 18 صفحة وعشر مساحات وحدات', 'actual', 'done', '2026-12', 'Built in this repository. Not independently audited.', 'تم بناؤه في هذا المستودع. لم يتم تدقيقه بشكل مستقل.'],
      ['Synthetic demonstration dataset with persistent local storage', 'مجموعة بيانات عرض اصطناعية مع تخزين محلي دائم', 'actual', 'done', '2026-12', 'Synthetic data only. No real patient records.', 'بيانات اصطناعية فقط. لا سجلات مرضى حقيقية.'],
      ['Deterministic administrative agent workflows with audit logs', 'مسارات عمل وكلاء إدارية حتمية مع سجلات تدقيق', 'actual', 'done', '2026-12', 'Execution history starts empty. Logs appear when an agent runs.', 'سجل التنفيذ يبدأ فارغاً. تظهر السجلات عند تشغيل وكيل.'],
      ['English and Arabic interface with RTL layout', 'واجهة إنجليزية وعربية مع تخطيط من اليمين إلى اليسار', 'actual', 'done', '2026-12', 'Full navigation and UI translation; seeded records have bilingual fields.', 'ترجمة كاملة للتنقل والواجهة؛ للسجلات الأولية حقول ثنائية اللغة.'],
      ['Signed hospital customers', 'عملاء مستشفيات متعاقدون', 'actual', 'not_started', '', 'Actual result: none. The company is pre-revenue.', 'النتيجة الفعلية: لا يوجد. الشركة قبل مرحلة الإيرادات.'],
      ['Regulatory approvals or clearances', 'موافقات أو تراخيص تنظيمية', 'actual', 'not_started', '', 'Actual result: none. No approval is claimed in any country.', 'النتيجة الفعلية: لا يوجد. لا يُدعى أي ترخيص في أي دولة.'],
      ['Clinical validation completed', 'اكتمال التحقق السريري', 'actual', 'not_started', '', 'Actual result: none. Clinical and imaging modules are research demonstrations only.', 'النتيجة الفعلية: لا يوجد. الوحدات السريرية والتصويرية عروض بحثية فقط.'],
      ['Security review and independent penetration test', 'مراجعة أمنية واختبار اختراق مستقل', 'planned', 'planned', '2027-Q1', 'Planned target. Not booked or completed.', 'هدف مخطط. لم يتم حجزه أو إنجازه.'],
      ['Regulatory consultant review in UAE and Saudi Arabia', 'مراجعة مستشار تنظيمي في الإمارات والسعودية', 'planned', 'planned', '2027-Q1', 'Planned target. No consultant engaged yet.', 'هدف مخطط. لم يتم التعاقد مع مستشار بعد.'],
      ['Pilot agreement with one private hospital group', 'اتفاقية تجربة مع مجموعة مستشفيات خاصة واحدة', 'planned', 'planned', '2027-Q2', 'Pipeline target only. No partner is signed.', 'هدف فقط. لا يوجد شريك متعاقد.'],
      ['Hospital sandbox pilot with synthetic data', 'تجربة في بيئة اختبار مستشفى ببيانات اصطناعية', 'planned', 'planned', '2027-Q2', 'Planned target after a signed pilot agreement.', 'هدف مخطط بعد توقيع اتفاقية تجربة.'],
      ['Post-pilot case study and pricing validation', 'دراسة حالة بعد التجربة والتحقق من التسعير', 'planned', 'planned', '2027-Q3', 'Planned target. No results exist yet.', 'هدف مخطط. لا توجد نتائج بعد.'],
      ['Seed financing round', 'جولة تمويل بذري', 'planned', 'planned', '2027-H2', 'Planning assumption only. No funds raised.', 'افتراض تخطيطي فقط. لم يتم جمع أي تمويل.'],
    ];
    milestones.forEach((m, i) =>
      insertRow(db, 'investor_milestones', {
        org_id: orgId, title_en: m[0], title_ar: m[1], category: m[2], status: m[3], target_date: m[4], notes_en: m[5], notes_ar: m[6], sort: i + 1,
      }),
    );

    // ---------- Accelerator readiness workspaces ----------
    const accelerators: Array<[string, string, string]> = [
      ['AE', 'Hub71+ AI', 'Eligibility not yet verified. Review current programme criteria before applying.'],
      ['AE', 'Hub71+ Life Sciences', 'Eligibility not yet verified. Life-sciences focus may require clinical or scientific milestones.'],
      ['AE', 'Abu Dhabi HealthTech Hub', 'Eligibility not yet verified. Confirm the current programme operator and criteria.'],
      ['SA', 'IPSAR', 'Eligibility not yet verified. Confirm current intake and requirements.'],
      ['SA', 'Saudi NIH Innovation Portal', 'Eligibility not yet verified. Confirm whether the current stage fits the portal criteria.'],
      ['SA', 'Monsha\'at', 'Eligibility depends on company registration and founder status. Not verified.'],
      ['QA', 'Startup Qatar START', 'Eligibility not yet verified.'],
      ['QA', 'Startup Qatar GROW', 'Only when eligible for the later stage. Not verified.'],
      ['BH', 'Tamkeen Riyada', 'Subject to founder and company eligibility. Not verified.'],
      ['OM', 'Oman Future Fund', 'Subject to eligibility and programme fit. Not verified.'],
    ];
    const accTasks: Array<[string, string]> = [
      ['Confirm eligibility criteria and deadlines on the official programme page', 'تأكيد معايير الأهلية والمواعيد النهائية من الصفحة الرسمية للبرنامج'],
      ['Prepare verified founder profile and company documents', 'إعداد ملف المؤسس الموثق ووثائق الشركة'],
      ['Prepare 12-slide investor deck', 'إعداد عرض المستثمرين المكون من 12 شريحة'],
      ['Prepare financial model, use of funds and pilot proposal', 'إعداد النموذج المالي واستخدام الأموال ومقترح التجربة'],
      ['Review regulatory roadmap and submit manually when verified ready', 'مراجعة خارطة الامتثال والتقديم يدوياً عند التأكد من الجاهزية'],
    ];
    accelerators.forEach((a, i) => {
      const aid = insertRow(db, 'accelerators', {
        org_id: orgId, country_code: a[0], name: a[1], eligibility_note: a[2], status: 'not_started', next_step: 'Verify eligibility on the official programme page.', sort: i + 1,
      });
      accTasks.forEach((t, j) => insertRow(db, 'accelerator_tasks', { org_id: orgId, accelerator_id: aid, title_en: t[0], title_ar: t[1], done: 0, sort: j + 1 }));
    });

    // ---------- Imaging research (synthetic phantoms, not patient images) ----------
    const samples: Array<[string, string, string, string, string, string, string]> = [
      ['PH-CT-001', 'CT', 'Synthetic thorax phantom', 'Geometric phantom with elliptical shapes and a calibration bar. Built for viewer and workflow testing. Not a patient scan and not for diagnosis.', 'شبح هندسي بأشكال بيضاوية وشريط معايرة. مبني لاختبار العارض وسير العمل. ليس صورة مريض وليس للتشخيص.', '/imaging/synthetic-phantom-ct.svg', JSON.stringify({ SOPClass: 'Synthetic phantom (not DICOM)', Modality: 'CT', Rows: 512, Columns: 512, SliceThicknessMm: 1.0, TransferSyntax: 'Not applicable — SVG phantom', PixelSpacing: 'Not applicable' })],
      ['PH-MR-002', 'MR', 'Synthetic brain phantom', 'Concentric geometric phantom for interface testing. No patient anatomy or derived patient data.', 'شبح هندسي متحد المركز لاختبار الواجهة. لا يحتوي تشريح مريض أو بيانات مشتقة منه.', '/imaging/synthetic-phantom-mr.svg', JSON.stringify({ SOPClass: 'Synthetic phantom (not DICOM)', Modality: 'MR', Rows: 512, Columns: 512, SliceThicknessMm: 3.0, TransferSyntax: 'Not applicable — SVG phantom', PixelSpacing: 'Not applicable' })],
      ['PH-CR-003', 'CR', 'Synthetic hand phantom', 'Five geometric bars on a calibration background. For layout tests only. Not an X-ray of a person.', 'خمسة أشرطة هندسية على خلفية معايرة. لاختبارات التخطيط فقط. ليست صورة أشعة لشخص.', '/imaging/synthetic-phantom-cr.svg', JSON.stringify({ SOPClass: 'Synthetic phantom (not DICOM)', Modality: 'CR', Rows: 512, Columns: 512, SliceThicknessMm: 'Not applicable', TransferSyntax: 'Not applicable — SVG phantom', PixelSpacing: 'Not applicable' })],
    ];
    for (const s of samples) {
      insertRow(db, 'imaging_samples', {
        org_id: orgId, sample_ref: s[0], modality: s[1], body_region: s[2], description: s[3], description_ar: s[4], file_ref: s[5], metadata_json: s[6], rows: 512, columns: 512,
      });
    }

    insertRow(db, 'audit_events', {
      org_id: orgId, actor: 'system', actor_role: 'system', action: 'demo_dataset_initialised', entity_type: 'organization', entity_id: String(orgId),
      detail: 'Synthetic demonstration dataset loaded. No real patient data. No agent has run yet.',
    });

    // ---------- Second tenant for isolation tests (not shown in the public demo) ----------
    const orgB = insertRow(db, 'organizations', {
      slug: 'altcare-demo', name_en: 'Al Noor Pilot Tenant (Synthetic Isolation Test)', name_ar: 'مستأجر تجريبي — النور (اختبار عزل اصطناعي)',
      country_code: 'SA', currency: 'SAR', timezone: 'Asia/Riyadh', date_format: 'DD/MM/YYYY', data_region: 'Local test instance — synthetic data only', is_demo: 1,
    });
    const adminB = hashPassword(DEMO_PASSWORD);
    insertRow(db, 'users', { org_id: orgB, email: 'admin@altcare.demo', name: 'Second Tenant Administrator', role: 'admin', password_hash: adminB.hash, password_salt: adminB.salt });
    const hospB = insertRow(db, 'hospitals', { org_id: orgB, name_en: 'Al Noor Isolation Hospital (Synthetic)', name_ar: 'مستشفى النور للعزل (اصطناعي)', city: 'Riyadh', country_code: 'SA', beds_total: 80, beds_occupied: 50 });
    insertRow(db, 'appointments', {
      org_id: orgB, hospital_id: hospB, patient_name: 'Isolation Test Patient B (SYN-B-0001)', mrn: 'SYN-B-0001', department: 'Family Medicine', department_ar: 'طب الأسرة',
      appointment_date: addDays(now, 1), appointment_time: '10:00', type: 'consultation', channel: 'demo_portal', status: 'confirmed', locale: 'en', notes: 'Tenant B isolation fixture.',
    });
    insertRow(db, 'audit_events', { org_id: orgB, actor: 'system', actor_role: 'system', action: 'demo_dataset_initialised', entity_type: 'organization', entity_id: String(orgB), detail: 'Second synthetic tenant created for isolation tests.' });

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
