import { useState } from 'react';
import { Lock } from 'lucide-react';
import { api, PUBLIC } from '../api';
import { PageHeader, Panel, Badge, StatusBadge, Empty, Field, Banner } from '../components/ui';
import { useApp } from '../state';

export default function Security() {
  const { data, t, toast, refresh } = useApp();
  const controls = data?.securityControls || [];
  const incidents = data?.securityIncidents || [];
  const [incident, setIncident] = useState({ title: 'Synthetic security exercise', severity: 'medium', owner: 'Demo security officer', description: 'Synthetic tabletop exercise only. No real incident occurred.' });

  const createIncident = async () => {
    try { await api(`${PUBLIC}/security/incidents`, { method: 'POST', body: incident }); await refresh(); toast(t('security.incidentCreated'), 'ok'); }
    catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
  };
  const resolveIncident = async (id: number) => {
    try { await api(`${PUBLIC}/security/incidents/${id}/resolve`, { method: 'POST', body: { actor: 'Demo security officer' } }); await refresh(); toast(t('security.incidentResolved'), 'ok'); }
    catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
  };

  if (!data) return <div className="panel p-6">{t('common.loading')}</div>;

  const grouped = ['access', 'data', 'audit', 'incident', 'backup', 'vulnerability'].map((cat) => ({ cat, items: controls.filter((c: any) => c.category === cat) })).filter((g) => g.items.length);

  return (
    <>
      <PageHeader titleKey="page.security.title" subtitleKey="page.security.subtitle" icon={Lock} />
      <Banner tone="info">{t('security.restriction')}</Banner>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Panel className="p-4">
          <h3 className="font-display mb-3 text-base font-bold">{t('security.controls')}</h3>
          <div className="space-y-4">
            {grouped.map((g) => (
              <div key={g.cat}>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">{g.cat}</p>
                <div className="space-y-2">
                  {g.items.map((c: any) => (
                    <div key={c.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs">
                      <div><p className="font-semibold">{c.title_en} / {c.title_ar}</p><p className="muted mt-1">{c.owner} · {c.last_test_date}</p><p className="muted mt-1">{c.evidence}</p></div>
                      <StatusBadge status={c.status} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Panel>
        <div className="space-y-4">
          <Panel className="p-4">
            <h3 className="font-display mb-3 text-base font-bold">{t('security.incidents')}</h3>
            <div className="space-y-2">
              {incidents.map((i: any) => (
                <div key={i.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2"><span className="font-semibold">{i.title}</span><StatusBadge status={i.status} /></div>
                  <p className="muted mt-1">{i.description}</p>
                  <p className="muted mt-1">{i.severity} · {i.owner} · {i.opened_at}</p>
                  {i.status !== 'resolved' && <button type="button" className="btn btn-sm btn-teal mt-2" onClick={() => resolveIncident(i.id)}>{t('common.resolve')}</button>}
                </div>
              ))}
              {incidents.length === 0 && <Empty text={t('common.noRecords')} />}
            </div>
          </Panel>
          <Panel className="p-4">
            <h3 className="font-display mb-3 text-base font-bold">{t('security.logIncident')}</h3>
            <div className="space-y-3">
              <Field label={t('common.title')}><input className="input" value={incident.title} onChange={(e) => setIncident({ ...incident, title: e.target.value })} /></Field>
              <Field label={t('common.severity')}><select className="input" value={incident.severity} onChange={(e) => setIncident({ ...incident, severity: e.target.value })}><option value="low">low</option><option value="medium">medium</option><option value="high">high</option><option value="critical">critical</option></select></Field>
              <Field label={t('common.owner')}><input className="input" value={incident.owner} onChange={(e) => setIncident({ ...incident, owner: e.target.value })} /></Field>
              <Field label={t('common.description')}><textarea className="input" value={incident.description} onChange={(e) => setIncident({ ...incident, description: e.target.value })} /></Field>
              <button type="button" className="btn btn-primary w-full" onClick={createIncident}>{t('common.create')}</button>
            </div>
          </Panel>
          <Panel className="p-4">
            <h3 className="font-display mb-3 text-base font-bold">{t('security.backup')}</h3>
            <p className="muted text-sm leading-relaxed">{t('security.backupText')}</p>
          </Panel>
        </div>
      </div>
    </>
  );
}
