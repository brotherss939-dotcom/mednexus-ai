import { useMemo, useState } from 'react';
import { Download, FlaskConical, Search } from 'lucide-react';
import { api, PUBLIC } from '../api';
import { PageHeader, Panel, Badge, Empty, Field, Banner } from '../components/ui';
import { useApp } from '../state';

export default function Research() {
  const { data, t, toast, refresh, lang } = useApp();
  const [q, setQ] = useState('');
  const [noteTitle, setNoteTitle] = useState('Research workspace note');
  const [noteText, setNoteText] = useState('Synthetic research note: review the curated references before citing them.');
  const [refId, setRefId] = useState<number | ''>('');
  const [agentQuery, setAgentQuery] = useState('clinical decision support software');
  const [agentResult, setAgentResult] = useState<any>(null);
  const refs = data?.references || [];
  const notes = data?.researchNotes || [];
  const filtered = useMemo(() => refs.filter((r: any) => {
    const hay = `${r.title} ${r.authors} ${r.tags.join(' ')} ${r.summary_en} ${r.summary_ar}`.toLowerCase();
    return !q || q.toLowerCase().split(/\s+/).every((w) => hay.includes(w));
  }), [refs, q]);

  const runAgent = async () => {
    try {
      const res = await api(`${PUBLIC}/agents/research/run`, { method: 'POST', body: { input: { query: agentQuery }, actor: 'Demo researcher' } });
      setAgentResult(res.run?.output || null);
      toast(t('research.agentRan'), 'ok');
    } catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
  };

  const saveNote = async () => {
    try {
      await api(`${PUBLIC}/research/notes`, { method: 'POST', body: { title: noteTitle, notes: noteText, reference_id: refId || null, created_by: 'Demo researcher' } });
      await refresh();
      toast(t('research.noteSaved'), 'ok');
    } catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
  };

  if (!data) return <div className="panel p-6">{t('common.loading')}</div>;

  return (
    <>
      <PageHeader titleKey="page.research.title" subtitleKey="page.research.subtitle" icon={FlaskConical} actions={
        <a className="btn btn-sm" href={`${PUBLIC}/export/research?lang=${lang}`}><Download size={14} /> {t('common.export')}</a>
      } />
      <Banner tone="info">{t('research.restriction')}</Banner>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_360px]">
        <Panel className="p-4">
          <div className="mb-3 flex flex-col gap-2 md:flex-row">
            <div className="relative flex-1"><Search size={15} className="absolute start-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" /><input className="input ps-9" placeholder={t('research.search')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
          </div>
          <div className="space-y-3">
            {filtered.map((r: any) => (
              <div key={r.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-sm">{r.title}</h3>
                    <p className="muted text-xs">{r.authors} · {r.source} · {r.year}</p>
                  </div>
                  <a className="btn btn-sm" href={r.url} target="_blank" rel="noreferrer">{t('research.openSource')}</a>
                </div>
                <p className="mt-2 text-sm leading-relaxed">{lang === 'ar' ? r.summary_ar : r.summary_en}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">{r.tags.map((tag: string) => <Badge key={tag} tone="muted">{tag}</Badge>)}</div>
                <p className="muted mt-2 text-xs">{t('research.category')}: {r.category}</p>
              </div>
            ))}
            {filtered.length === 0 && <Empty text={t('research.noMatches')} />}
          </div>
        </Panel>
        <div className="space-y-4">
          <Panel className="p-4">
            <h3 className="font-display mb-3 text-base font-bold">{t('research.agentTitle')}</h3>
            <Field label={t('research.query')}><input className="input" value={agentQuery} onChange={(e) => setAgentQuery(e.target.value)} /></Field>
            <button type="button" className="btn btn-primary mt-3 w-full" onClick={runAgent}>{t('common.run')}</button>
            {agentResult && (
              <div className="mt-3 space-y-2">
                <p className="text-xs font-semibold">{agentResult.matches?.length || 0} {t('research.matches')}</p>
                {(agentResult.matches || []).map((m: any) => <div key={m.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs"><p className="font-semibold">{m.title}</p><p className="muted">{m.authors} · {m.year} · score {m.score}</p></div>)}
                <p className="muted text-xs">{agentResult.note}</p>
              </div>
            )}
          </Panel>
          <Panel className="p-4">
            <h3 className="font-display mb-3 text-base font-bold">{t('research.workspace')}</h3>
            <Field label={t('research.noteTitle')}><input className="input" value={noteTitle} onChange={(e) => setNoteTitle(e.target.value)} /></Field>
            <Field label={t('research.reference')}><select className="input" value={refId} onChange={(e) => setRefId(e.target.value ? Number(e.target.value) : '')}><option value="">{t('common.none')}</option>{refs.map((r: any) => <option key={r.id} value={r.id}>{r.title.slice(0, 60)}</option>)}</select></Field>
            <Field label={t('research.notes')}><textarea className="input" value={noteText} onChange={(e) => setNoteText(e.target.value)} /></Field>
            <button type="button" className="btn btn-primary mt-3 w-full" onClick={saveNote}>{t('common.save')}</button>
            <div className="mt-4 space-y-2">{notes.map((n: any) => <div key={n.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs"><p className="font-semibold">{n.title}</p><p className="muted mt-1">{n.notes}</p><p className="muted mt-1">{n.created_by} · {new Date(n.created_at).toLocaleString()}</p></div>)}</div>
          </Panel>
        </div>
      </div>
    </>
  );
}
