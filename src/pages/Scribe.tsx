import { useMemo, useState } from 'react';
import { FileHeart, Plus } from 'lucide-react';
import { api, PUBLIC } from '../api';
import { PageHeader, Panel, Badge, StatusBadge, Empty, Field, Select, Tabs, Banner } from '../components/ui';
import { useApp } from '../state';

const SOAP_FIELDS = ['subjective', 'objective', 'assessment', 'plan'];
const DISCHARGE_FIELDS = ['summary', 'course', 'medications', 'followUp', 'dischargeConditions'];

export default function Scribe() {
  const { data, t, toast, refresh, lang } = useApp();
  const [kind, setKind] = useState<'soap' | 'discharge'>('soap');
  const [title, setTitle] = useState('SYNTHETIC DEMO — Scribe draft');
  const [encounterRef, setEncounterRef] = useState('ENC-SYN-NEW');
  const [transcript, setTranscript] = useState('SYNTHETIC DEMO TRANSCRIPT. Patient reports two days of mild headache and nasal congestion. No shortness of breath. Temperature 37.2 C, pulse 76, blood pressure 118/74, oxygen saturation 98 percent. Plan: rest, fluids, review if symptoms worsen.');
  const [selected, setSelected] = useState<number | null>(null);
  const [content, setContent] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const notes = data?.notes || [];
  const selectedNote = useMemo(() => notes.find((n: any) => n.id === selected) || notes[0] || null, [notes, selected]);
  const fields = selectedNote?.kind === 'discharge' ? DISCHARGE_FIELDS : SOAP_FIELDS;

  const generate = async () => {
    setSaving(true);
    try {
      const res = await api(`${PUBLIC}/notes/draft`, { method: 'POST', body: { kind, title, transcript, encounterRef } });
      await refresh();
      setSelected(res.noteId);
      toast(t('scribe.draftCreated'), 'ok');
    } catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
    finally { setSaving(false); }
  };

  const openNote = (note: any) => {
    setSelected(note.id);
    setContent(note.current_content || {});
  };

  const saveEdit = async () => {
    if (!selectedNote) return;
    setSaving(true);
    try {
      await api(`${PUBLIC}/notes/${selectedNote.id}`, { method: 'PATCH', body: { content, changeReason: 'clinician_edit', actor: 'Demo Clinician Reviewer' } });
      await refresh();
      toast(t('scribe.saved'), 'ok');
    } catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
    finally { setSaving(false); }
  };

  const approve = async () => {
    if (!selectedNote) return;
    setSaving(true);
    try {
      await api(`${PUBLIC}/notes/${selectedNote.id}`, { method: 'PATCH', body: { approve: true, actor: 'Demo Clinician Reviewer' } });
      await refresh();
      toast(t('scribe.approved'), 'ok');
    } catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
    finally { setSaving(false); }
  };

  if (!data) return <div className="panel p-6">{t('common.loading')}</div>;

  return (
    <>
      <PageHeader titleKey="page.scribe.title" subtitleKey="page.scribe.subtitle" icon={FileHeart} />
      <Banner tone="warn">{t('scribe.restriction')}</Banner>
      <div className="mt-4 grid gap-4 xl:grid-cols-[360px_1fr]">
        <Panel className="p-4">
          <h3 className="font-display mb-3 text-base font-bold">{t('scribe.generateDraft')}</h3>
          <div className="space-y-3">
            <Field label={t('common.type')}><Select value={kind} onChange={(v) => setKind(v as 'soap' | 'discharge')} options={[{ value: 'soap', label: 'SOAP' }, { value: 'discharge', label: t('scribe.dischargeSummary') }]} /></Field>
            <Field label={t('scribe.title')}><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
            <Field label={t('scribe.encounter')}><input className="input" value={encounterRef} onChange={(e) => setEncounterRef(e.target.value)} /></Field>
            <Field label={t('scribe.transcript')}><textarea className="input" value={transcript} onChange={(e) => setTranscript(e.target.value)} /></Field>
            <button type="button" className="btn btn-primary w-full" onClick={generate} disabled={saving}>{saving ? t('common.saving') : t('scribe.generate')}</button>
          </div>
          <div className="mt-5 space-y-2">
            <h4 className="text-sm font-semibold">{t('scribe.savedDrafts')}</h4>
            {notes.map((n: any) => (
              <button type="button" key={n.id} onClick={() => openNote(n)} className={`w-full rounded-xl border p-3 text-start ${selectedNote?.id === n.id ? 'border-[var(--brand)] bg-[var(--brand-soft)]' : 'border-[var(--border)] bg-[var(--surface-2)]'}`}>
                <div className="flex items-center justify-between gap-2"><span className="font-semibold text-sm">{n.title}</span><StatusBadge status={n.status} /></div>
                <p className="muted mt-1 text-xs">{n.kind.toUpperCase()} · v{n.current_version} · {n.encounter_ref}</p>
              </button>
            ))}
            {notes.length === 0 && <Empty text={t('common.noRecords')} />}
          </div>
        </Panel>
        <Panel className="p-4 md:p-5">
          {!selectedNote ? <Empty text={t('scribe.selectDraft')} /> : (
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg font-bold">{selectedNote.title}</h3>
                  <p className="muted text-xs">{selectedNote.kind.toUpperCase()} · {t('common.status')}: <StatusBadge status={selectedNote.status} /> · v{selectedNote.current_version}</p>
                </div>
                <div className="flex gap-2">
                  <button type="button" className="btn btn-sm" onClick={saveEdit} disabled={saving}>{t('common.save')}</button>
                  <button type="button" className="btn btn-sm btn-teal" onClick={approve} disabled={saving || selectedNote.status === 'approved'}>{t('common.approve')}</button>
                </div>
              </div>
              <div className="mb-4 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs leading-relaxed">{selectedNote.current_content?.disclaimer || t('scribe.disclaimer')}</div>
              <div className="grid gap-3">
                {fields.map((field) => (
                  <Field key={field} label={field.replace(/([A-Z])/g, ' $1').trim()}>
                    <textarea className="input" value={content[field] ?? selectedNote.current_content?.[field] ?? ''} onChange={(e) => setContent({ ...content, [field]: e.target.value })} />
                  </Field>
                ))}
              </div>
              <h4 className="font-display mt-5 text-sm font-bold">{t('scribe.versionHistory')}</h4>
              <div className="mt-2 space-y-2">
                {(selectedNote.versions || []).slice().reverse().map((v: any) => (
                  <details key={v.version} className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
                    <summary className="cursor-pointer text-xs font-semibold">v{v.version} · {v.change_reason} · {v.created_by} · {new Date(v.created_at).toLocaleString()}</summary>
                    <pre className="mono mt-2 whitespace-pre-wrap text-[0.7rem]">{JSON.stringify(v.content, null, 2)}</pre>
                  </details>
                ))}
              </div>
            </>
          )}
        </Panel>
      </div>
    </>
  );
}
