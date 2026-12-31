import { useMemo, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import GulfMap from '../components/GulfMap';
import { api, PUBLIC } from '../api';
import { PageHeader, Panel, Badge, Empty, Field, Banner } from '../components/ui';
import { useApp } from '../state';

export default function Investor() {
  const { data, t, toast, refresh, lang } = useApp();
  const milestones = data?.investorMilestones || [];
  const accelerators = data?.accelerators || [];
  const [beds, setBeds] = useState(120);
  const [price, setPrice] = useState(4);
  const [adoption, setAdoption] = useState(65);
  const [accTask, setAccTask] = useState<Record<number, boolean>>({});

  const revenue = useMemo(() => Math.round(beds * price * 12 * (adoption / 100)), [beds, price, adoption]);

  const toggleTask = async (accId: number, taskId: number, done: boolean) => {
    try { await api(`${PUBLIC}/accelerators/${accId}/tasks/${taskId}`, { method: 'PATCH', body: { done } }); await refresh(); toast(t('investor.taskUpdated'), 'ok'); }
    catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
  };

  if (!data) return <div className="panel p-6">{t('common.loading')}</div>;

  return (
    <>
      <PageHeader titleKey="page.investor.title" subtitleKey="page.investor.subtitle" icon={TrendingUp} />
      <Banner tone="info">{t('investor.restriction')}</Banner>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <Panel className="p-4">
          <h3 className="font-display mb-3 text-base font-bold">{t('investor.overview')}</h3>
          <p className="muted text-sm leading-relaxed">{t('investor.overviewText')}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs"><p className="font-semibold">{t('investor.problem')}</p><p className="muted mt-1">{t('investor.problemText')}</p></div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs"><p className="font-semibold">{t('investor.solution')}</p><p className="muted mt-1">{t('investor.solutionText')}</p></div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs"><p className="font-semibold">{t('investor.market')}</p><p className="muted mt-1">{t('investor.marketText')}</p></div>
          </div>
        </Panel>
        <Panel className="p-4">
          <h3 className="font-display mb-3 text-base font-bold">{t('investor.ask')}</h3>
          <p className="muted text-sm leading-relaxed">{t('investor.askText')}</p>
          <div className="mt-3 rounded-2xl border border-[var(--brand)]/30 bg-[var(--brand-soft)] p-4">
            <p className="text-xs font-semibold uppercase text-[var(--brand-deep)]">{t('investor.useOfFunds')}</p>
            <ul className="mt-2 space-y-1 text-xs text-[var(--brand-deep)]">
              <li>• {t('investor.fund1')}</li><li>• {t('investor.fund2')}</li><li>• {t('investor.fund3')}</li>
            </ul>
          </div>
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Panel className="p-4">
          <h3 className="font-display mb-3 text-base font-bold">{t('investor.milestones')}</h3>
          <div className="space-y-2">
            {milestones.map((m: any) => (
              <div key={m.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs">
                <div><p className="font-semibold">{lang === 'ar' ? m.title_ar : m.title_en}</p><p className="muted mt-1">{m.category} · {m.target_date}</p><p className="muted mt-1">{lang === 'ar' ? m.notes_ar : m.notes_en}</p></div>
                <Badge tone={m.status === 'done' ? 'ok' : m.status === 'in_progress' ? 'warn' : 'muted'}>{m.status}</Badge>
              </div>
            ))}
          </div>
        </Panel>
        <Panel className="p-4">
          <h3 className="font-display mb-3 text-base font-bold">{t('investor.gulfMap')}</h3>
          <GulfMap />
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Panel className="p-4">
          <h3 className="font-display mb-3 text-base font-bold">{t('investor.model')}</h3>
          <div className="space-y-3">
            <Field label={`${t('investor.beds')}: ${beds}`}><input type="range" min={20} max={500} value={beds} onChange={(e) => setBeds(Number(e.target.value))} className="w-full" /></Field>
            <Field label={`${t('investor.price')}: ${price} USD`}><input type="range" min={1} max={15} value={price} onChange={(e) => setPrice(Number(e.target.value))} className="w-full" /></Field>
            <Field label={`${t('investor.adoption')}: ${adoption}%`}><input type="range" min={10} max={100} value={adoption} onChange={(e) => setAdoption(Number(e.target.value))} className="w-full" /></Field>
            <div className="rounded-2xl border border-[var(--brand)]/30 bg-[var(--brand-soft)] p-4 text-center">
              <p className="muted text-xs">{t('investor.annualRevenue')}</p>
              <p className="kpi-value mt-1 text-[var(--brand-deep)]">${revenue.toLocaleString()}</p>
              <p className="muted mt-1 text-xs">{t('investor.modelNote')}</p>
            </div>
          </div>
        </Panel>
        <Panel className="p-4">
          <h3 className="font-display mb-3 text-base font-bold">{t('investor.accelerators')}</h3>
          <div className="space-y-3">
            {accelerators.map((a: any) => (
              <div key={a.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs">
                <div className="flex items-center justify-between gap-2"><p className="font-semibold">{a.name}</p><Badge tone={a.status === 'eligible' ? 'ok' : 'warn'}>{a.status}</Badge></div>
                <p className="muted mt-1">{a.country_code} · {a.eligibility_note}</p>
                <p className="muted mt-1">{a.next_step}</p>
                <div className="mt-2 space-y-1">
                  {(a.tasks || []).map((task: any) => (
                    <label key={task.id} className="flex items-center gap-2">
                      <input type="checkbox" checked={task.done} onChange={(e) => toggleTask(a.id, task.id, e.target.checked)} />
                      <span className={task.done ? 'line-through opacity-60' : ''}>{lang === 'ar' ? task.title_ar : task.title_en}</span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </>
  );
}
