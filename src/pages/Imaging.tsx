import { useMemo, useState } from 'react';
import { ScanLine } from 'lucide-react';
import { api, PUBLIC } from '../api';
import { PageHeader, Panel, Badge, Empty, Field, Select, Banner } from '../components/ui';
import { useApp } from '../state';

export default function Imaging() {
  const { data, t, toast, refresh, lang } = useApp();
  const samples = data?.imagingSamples || [];
  const evals = data?.imagingEvaluations || [];
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [window, setWindow] = useState(100);
  const [level, setLevel] = useState(50);
  const [modelRef, setModelRef] = useState('demo-classifier-v0');
  const [notes, setNotes] = useState('Synthetic phantom only. No clinical validation.');
  const selected = samples.find((s: any) => s.id === (selectedId || samples[0]?.id)) || samples[0];

  const runEval = async () => {
    if (!selected) return;
    try {
      await api(`${PUBLIC}/imaging/evaluate`, { method: 'POST', body: { sampleId: selected.id, modelRef, notes, createdBy: 'Demo imaging reviewer' } });
      await refresh();
      toast(t('imaging.evalCreated'), 'ok');
    } catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
  };

  if (!data) return <div className="panel p-6">{t('common.loading')}</div>;

  return (
    <>
      <PageHeader titleKey="page.imaging.title" subtitleKey="page.imaging.subtitle" icon={ScanLine} />
      <Banner tone="danger">{t('imaging.restriction')}</Banner>
      <div className="mt-4 grid gap-4 xl:grid-cols-[320px_1fr]">
        <Panel className="p-3">
          <h3 className="font-display mb-3 text-base font-bold">{t('imaging.samples')}</h3>
          <div className="space-y-2">
            {samples.map((s: any) => (
              <button key={s.id} type="button" onClick={() => setSelectedId(s.id)} className={`w-full rounded-xl border p-3 text-start ${selected?.id === s.id ? 'border-[var(--brand)] bg-[var(--brand-soft)]' : 'border-[var(--border)] bg-[var(--surface-2)]'}`}>
                <div className="flex items-center justify-between gap-2"><span className="font-semibold text-sm">{s.sample_ref}</span><Badge tone="muted">{s.modality}</Badge></div>
                <p className="muted mt-1 text-xs">{lang === 'ar' ? s.description_ar : s.description}</p>
                <p className="muted mt-1 text-xs">{s.body_region} · {s.rows}x{s.columns}</p>
              </button>
            ))}
          </div>
        </Panel>
        <div className="space-y-4">
          {selected && (
            <Panel className="p-4">
              <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
                <div className="rounded-2xl border border-[var(--border)] bg-black/90 p-3">
                  <img src={selected.file_ref} alt="synthetic phantom" className="mx-auto block max-h-[320px] w-full object-contain" style={{ filter: `contrast(${window}%) brightness(${level}%)` }} />
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <Field label={t('imaging.window')}><input type="range" min={50} max={200} value={window} onChange={(e) => setWindow(Number(e.target.value))} className="w-full" /></Field>
                    <Field label={t('imaging.level')}><input type="range" min={20} max={150} value={level} onChange={(e) => setLevel(Number(e.target.value))} className="w-full" /></Field>
                  </div>
                </div>
                <div className="space-y-3">
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs">
                    <p className="font-semibold">{selected.sample_ref}</p>
                    <p className="muted mt-1">{selected.modality} · {selected.body_region}</p>
                    <p className="muted mt-1">{t('imaging.dimensions')}: {selected.rows} x {selected.columns}</p>
                    <p className="muted mt-1">{t('imaging.synthetic')}: {selected.is_synthetic ? t('common.yes') : t('common.no')}</p>
                    <p className="muted mt-1">{selected.metadata}</p>
                  </div>
                  <Field label={t('imaging.model')}><input className="input" value={modelRef} onChange={(e) => setModelRef(e.target.value)} /></Field>
                  <Field label={t('common.notes')}><textarea className="input" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
                  <button type="button" className="btn btn-primary w-full" onClick={runEval}>{t('imaging.evaluate')}</button>
                </div>
              </div>
            </Panel>
          )}
          <Panel className="p-4">
            <h3 className="font-display mb-3 text-base font-bold">{t('imaging.evaluations')}</h3>
            {evals.length === 0 ? <Empty text={t('common.noRecords')} /> : (
              <div className="space-y-2">
                {evals.map((e: any) => (
                  <div key={e.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs">
                    <div className="flex items-center justify-between gap-2"><span className="font-semibold">{e.model_ref}</span><Badge tone={e.status === 'completed' ? 'ok' : 'warn'}>{e.status}</Badge></div>
                    <p className="muted mt-1">{e.notes}</p>
                    <p className="muted mt-1">{e.created_by} · {new Date(e.created_at).toLocaleString()}</p>
                    <pre className="mono mt-2 whitespace-pre-wrap">{JSON.stringify(e.checks, null, 2)}</pre>
                  </div>
                ))}
              </div>
            )}
          </Panel>
          <Panel className="p-4">
            <h3 className="font-display mb-3 text-base font-bold">{t('imaging.architecture')}</h3>
            <p className="muted text-sm leading-relaxed">{t('imaging.archText')}</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs"><p className="font-semibold">DICOM</p><p className="muted mt-1">{t('imaging.dicom')}</p></div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs"><p className="font-semibold">PACS</p><p className="muted mt-1">{t('imaging.pacs')}</p></div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs"><p className="font-semibold">AI</p><p className="muted mt-1">{t('imaging.ai')}</p></div>
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}
