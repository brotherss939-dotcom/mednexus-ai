import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { PageHeader, Panel, Badge, Tabs } from '../components/ui';
import { useApp } from '../state';

const tabs = [
  { id: 'overview', label: 'Overview' },
  { id: 'installation', label: 'Installation' },
  { id: 'architecture', label: 'Architecture' },
  { id: 'security', label: 'Security' },
  { id: 'ai', label: 'AI Model' },
  { id: 'regulatory', label: 'Regulatory' },
  { id: 'testing', label: 'Testing' },
  { id: 'deployment', label: 'Deployment' },
  { id: 'limitations', label: 'Known Limitations' },
];

export default function Docs() {
  const { t } = useApp();
  const [tab, setTab] = useState('overview');
  return (
    <>
      <PageHeader titleKey="page.docs.title" subtitleKey="page.docs.subtitle" icon={BookOpen} />
      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      <Panel className="mt-4 p-5">
        {tab === 'overview' && <Doc title="MEDNEXUS AI — Bilingual Healthcare Operations MVP" body="MEDNEXUS AI is a synthetic-data demonstration platform for bilingual healthcare operations in the Gulf region. It includes 18 routes, 10 functional modules, 8 role-bounded AI agents, and a Fastify + SQLite backend. All records are synthetic demo data. No real patient data, clinical validation, regulatory approval, customers, or revenue is claimed." />}
        {tab === 'installation' && <Doc title="Installation" body="Prerequisites: Node 22+, npm. Install dependencies with npm install. Start development with npm run dev. Build with npm run build. The server uses node:sqlite and creates mednexus.db on first run. SESSION_SECRET is required in production; development uses an ephemeral secret." />}
        {tab === 'architecture' && <Doc title="Architecture" body="Frontend: React 18, TypeScript, Vite, Tailwind CSS. Backend: Fastify, Node 22, node:sqlite. Routes: /api/public demo endpoints and /api/enterprise tenant endpoints. Shared components: Layout, UI primitives, Chart, HospitalNetwork3D, GulfMap. Data flow: bootstrap payload on load, mutations per page, audit trail for every change." />}
        {tab === 'security' && <Doc title="Security" body="RBAC roles: admin, operator, clinician, viewer. Tenant isolation by org_id. Audit events for every mutation. Security headers via Fastify. Input validation with zod-like checks. Synthetic data only. No real PHI. Incident logging and control status tracking included." />}
        {tab === 'ai' && <Doc title="AI Model" body="Eight agents: Appointment, Documentation, Coding, Routing, Inventory, Reporting, Research, Compliance, Security. All run on synthetic data. Documentation agent produces drafts only; clinician approval required. No clinical decision support or diagnosis is provided. Research agent searches curated references only." />}
        {tab === 'regulatory' && <Doc title="Regulatory" body="Profiles for UAE, Saudi Arabia, Qatar, Kuwait, Bahrain, Oman. Application status tracking only — no approved status is claimed. Consultant review, evidence verification, and open questions are tracked. Data residency and intended use documented per country." />}
        {tab === 'testing' && <Doc title="Testing" body="API smoke tests, tenant isolation tests, agent workflow tests, and frontend typecheck/build. Run npm run typecheck and npm run build. Backend smoke: curl /api/public/bootstrap. See tests/ directory for test scripts." />}
        {tab === 'deployment' && <Doc title="Deployment" body="Build frontend with npm run build. Serve static assets from dist/. Run server with node server/index.js or npm run server. Set SESSION_SECRET and PORT environment variables. SQLite database file persists between restarts." />}
        {tab === 'limitations' && <Doc title="Known Limitations" body="Synthetic data only. No real integrations. No clinical validation. No regulatory approvals. No customers or revenue. Imaging uses synthetic SVG phantoms, not DICOM. Forecasting uses deterministic seeded data, not trained ML models. Single-tenant demo with one seeded organisation plus one second tenant for isolation tests." />}
      </Panel>
    </>
  );
}
function Doc({ title, body }: any) { return <div><h2 className="font-display text-xl font-bold">{title}</h2><p className="muted mt-3 text-sm leading-relaxed whitespace-pre-line">{body}</p></div>; }
