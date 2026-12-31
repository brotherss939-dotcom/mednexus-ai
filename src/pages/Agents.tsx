import { useMemo, useState } from 'react';
import { Bot, Play, Power } from 'lucide-react';
import { api, PUBLIC } from '../api';
import { PageHeader, Panel, Badge, StatusBadge, Empty, Field, Select, Banner } from '../components/ui';
import { useApp } from '../state';

export default function Agents() {
  const { data, t, toast, refresh, lang } = useApp();
  const agents = data?.agents || [];
  const runs = data?.agentRuns || [];
  const appointments = (data?.appointments || []).filter((a: any) => a.status === 'requested');
  const tasks = (data?.tasks || []).filter((t: any) => t.status !== 'done');
  const [selectedAgent, setSelectedAgent] = useState('appointment');
  const [input, setInput] = useState<any>({});
  const [saving, setSaving] = useState(false);

  const agent = agents.find((a: any) => a.agent_key === selectedAgent);
  const runAgent = async () => {
    setSaving(true);
    try {
      await api(`${PUBLIC}/agents/${selectedAgent}/run`, { method: 'POST', body: { input, actor: 'Demo operator (synthetic demo)' } });
      await refresh();
      toast(t('agents.runCreated'), 'ok');
    } catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
    finally { setSaving(false); }
  };
  const decide = async (runId: number, decision: 'approve' | 'reject') => {
    try {
      await api(`${PUBLIC}/agent-runs/${runId}/decision`, { method: 'POST', body: { decision, actor: 'Demo approver (synthetic demo)' } });
      await refresh();
      toast(decision === 'approve' ? t('agents.approved') : t('agents.rejected'), 'ok');
    } catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
  };
  const toggle = async (key: string, enabled: boolean) => {
    try { await api(`${PUBLIC}/agents/${key}/toggle`, { method: 'POST', body: { enabled } }); await refresh(); toast(t('agents.toggled'), 'ok'); }
    catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
  };

  const agentForm = () => {
    switch (selectedAgent) {
      case 'appointment':
        return <Field label={t('agents.appointmentId')}><Select value={String(input.appointmentId || appointments[0]?.id || '')} onChange={(v) => setInput({ appointmentId: Number(v) })} options={appointments.map((a: any) => ({ value: String(a.id), label: `#${a.id} ${lang === 'ar' ? a.patient_name_ar || a.patient_name : a.patient_name} ${a.appointment_date}` }))} /></Field>;
      case 'routing':
        return <Field label={t('agents.taskId')}><Select value={String(input.taskId || tasks[0]?.id || '')} onChange={(v) => setInput({ taskId: Number(v) })} options={tasks.map((t: any) => ({ value: String(t.id), label: `#${t.id} ${lang === 'ar' ? t.title_ar : t.title_en}` }))} /></Field>;
      case 'documentation':
        return <Field label={t('agents.transcript')}><textarea className="input" value={input.transcript || ''} onChange={(e) => setInput({ ...input, transcript: e.target.value, title: input.title })} /><input className="input mt-2" placeholder={t('agents.draftTitle')} value={input.title || ''} onChange={(e) => setInput({ ...input, title: e.target.value })} /></Field>;
      case 'inventory':
        return <p className="muted text-sm">{t('agents.inventoryAuto')}</p>;
      case 'reporting':
        return <p className="muted text-sm">{t('agents.reportingAuto')}</p>;
      case 'research':
        return <Field label={t('agents.query')}><input className="input" value={input.query || ''} onChange={(e) => setInput({ query: e.target.value })} /></Field>;
      case 'compliance':
        return <p className="muted text-sm">{t('agents.complianceAuto')}</p>;
      case 'security':
        return <p className="muted text-sm">{t('agents.securityAuto')}</p>;
      default:
        return null;
    }
  };

  if (!data) return <div className="panel p-6">{t('common.loading')}</div>;

  return (
    <>
      <PageHeader titleKey="page.agents.title" subtitleKey="page.agents.subtitle" icon={Bot} />
      <Banner tone="warn">{t('agents.restriction')}</Banner>
      <div className="mt-4 grid gap-4 xl:grid-cols-[300px_1fr]">
        <Panel className="p-3">
          <div className="space-y-1">
            {agents.map((a: any) => (
              <button key={a.id} type="button" onClick={() => { setSelectedAgent(a.agent_key); setInput({}); }} className={`w-full rounded-xl border p-3 text-start ${selectedAgent === a.agent_key ? 'border-[var(--brand)] bg-[var(--brand-soft)]' : 'border-[var(--border)] bg-[var(--surface-2)]'}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm">{lang === 'ar' ? a.name_ar : a.name_en}</span>
                  <button type="button" onClick={(e) => { e.stopPropagation(); toggle(a.agent_key, !a.enabled); }} className="btn btn-ghost btn-sm h-7 w-7 !p-0" aria-label={t('agents.toggle')}><Power size={13} className={a.enabled ? 'text-[var(--ok)]' : 'text-[var(--muted)]'} /></button>
                </div>
                <p className="muted mt-1 text-xs leading-relaxed">{lang === 'ar' ? a.description_ar : a.description_en}</p>
                <div className="mt-2 flex flex-wrap gap-1.5"><Badge tone={a.enabled ? 'ok' : 'muted'}>{a.enabled ? t('common.enabled') : t('common.disabled')}</Badge>{a.requires_approval === 1 && <Badge tone="warn">{t('common.approvalRequired')}</Badge>}</div>
              </button>
            ))}
          </div>
        </Panel>
        <div className="space-y-4">
          <Panel className="p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold">{lang === 'ar' ? agent?.name_ar : agent?.name_en}</h3>
                <p className="muted text-xs">{lang === 'ar' ? agent?.trigger_ar : agent?.trigger_en}</p>
              </div>
              <Badge tone="info">{agent?.permissions}</Badge>
            </div>
            <div className="space-y-3">{agentForm()}</div>
            <button type="button" className="btn btn-primary mt-4" onClick={runAgent} disabled={saving || !agent?.enabled}><Play size={14} /> {saving ? t('common.running') : t('common.run')}</button>
          </Panel>

          <Panel className="p-4">
            <h3 className="font-display mb-3 text-base font-bold">{t('agents.history')}</h3>
            <div className="space-y-3">
              {runs.map((r: any) => (
                <div key={r.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm">{lang === 'ar' ? r.agent_name_ar : r.agent_name_en}</span>
                      <StatusBadge status={r.status} />
                      <Badge tone="muted">{r.validation}</Badge>
                    </div>
                    <span className="muted text-xs">{new Date(r.created_at).toLocaleString()}</span>
                  </div>
                  {r.error && <p className="mt-2 text-xs text-[var(--danger)]">{r.error}</p>}
                  {r.status === 'pending_approval' && (
                    <div className="mt-3 flex gap-2">
                      <button type="button" className="btn btn-sm btn-teal" onClick={() => decide(r.id, 'approve')}>{t('common.approve')}</button>
                      <button type="button" className="btn btn-sm btn-danger" onClick={() => decide(r.id, 'reject')}>{t('common.reject')}</button>
                    </div>
                  )}
                  {r.output && Object.keys(r.output).length > 0 && (
                    <details className="mt-3">
                      <summary className="cursor-pointer text-xs font-semibold">{t('agents.viewOutput')}</summary>
                      <pre className="mono mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-xl bg-[var(--surface)] p-3 text-[0.7rem]">{JSON.stringify(r.output, null, 2)}</pre>
                    </details>
                  )}
                  {r.approved_by && <p className="muted mt-2 text-xs">{t('agents.decisionBy')}: {r.approved_by} · {r.approved_at}</p>}
                </div>
              ))}
              {runs.length === 0 && <Empty text={t('common.noRecords')} />}
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}
