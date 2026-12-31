import { useState } from 'react';
import { HeartPulse, ShieldCheck } from 'lucide-react';
import { api, PUBLIC } from '../api';
import { PageHeader, Panel, Badge, StatusBadge, Empty, Field, Banner } from '../components/ui';
import { useApp } from '../state';

export default function Clinical() {
  const { data, t, toast, refresh, lang } = useApp();
  const topics = data?.clinicalTopics || [];
  const reviews = data?.clinicalReviews || [];
  const refs = data?.references || [];
  const [topicId, setTopicId] = useState<number | ''>('');
  const [reviewer, setReviewer] = useState('Demo Clinician Reviewer');
  const [notes, setNotes] = useState('Research-only review. No patient-specific recommendation was generated.');
  const [ack, setAck] = useState(false);

  const openReview = async () => {
    if (!topicId || !ack) { toast(t('clinical.ackRequired'), 'error'); return; }
    try {
      await api(`${PUBLIC}/clinical/reviews`, { method: 'POST', body: { topicId: Number(topicId), reviewer, notes, restrictionAck: true } });
      await refresh();
      toast(t('clinical.reviewOpened'), 'ok');
    } catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
  };

  const decide = async (id: number, decision: 'approved_research' | 'returned') => {
    try {
      await api(`${PUBLIC}/clinical/reviews/${id}/decision`, { method: 'POST', body: { decision, reviewer, notes } });
      await refresh();
      toast(t('clinical.decisionSaved'), 'ok');
    } catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
  };

  if (!data) return <div className="panel p-6">{t('common.loading')}</div>;

  return (
    <>
      <PageHeader titleKey="page.clinical.title" subtitleKey="page.clinical.subtitle" icon={HeartPulse} />
      <Banner tone="danger">{t('clinical.restriction')}</Banner>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          {topics.map((topic: any) => (
            <Panel key={topic.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-bold">{lang === 'ar' ? topic.title_ar : topic.title_en}</h3>
                  <p className="muted mt-1 text-sm leading-relaxed">{lang === 'ar' ? topic.summary_ar : topic.summary_en}</p>
                </div>
                <Badge tone="warn">{t('clinical.researchOnly')}</Badge>
              </div>
              <div className="mt-3">
                <p className="muted text-xs font-semibold uppercase">{t('clinical.evidence')}</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {topic.reference_keys.map((key: string) => {
                    const ref = refs.find((r: any) => r.citation_key === key);
                    return ref ? <a key={key} href={ref.url} target="_blank" rel="noreferrer" className="chip">{ref.title.slice(0, 42)}</a> : <span key={key} className="chip">{key}</span>;
                  })}
                </div>
              </div>
            </Panel>
          ))}
        </div>
        <div className="space-y-4">
          <Panel className="p-4">
            <h3 className="font-display mb-3 text-base font-bold">{t('clinical.openReview')}</h3>
            <div className="space-y-3">
              <Field label={t('clinical.topic')}><select className="input" value={topicId} onChange={(e) => setTopicId(e.target.value ? Number(e.target.value) : '')}><option value="">{t('common.select')}</option>{topics.map((tp: any) => <option key={tp.id} value={tp.id}>{lang === 'ar' ? tp.title_ar : tp.title_en}</option>)}</select></Field>
              <Field label={t('common.reviewer')}><input className="input" value={reviewer} onChange={(e) => setReviewer(e.target.value)} /></Field>
              <Field label={t('common.notes')}><textarea className="input" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
              <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-1" /><span>{t('clinical.ackText')}</span></label>
              <button type="button" className="btn btn-primary w-full" onClick={openReview}>{t('clinical.openReview')}</button>
            </div>
          </Panel>
          <Panel className="p-4">
            <h3 className="font-display mb-3 text-base font-bold">{t('clinical.reviews')}</h3>
            <div className="space-y-2">
              {reviews.map((r: any) => (
                <div key={r.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2"><span className="font-semibold">{r.reviewer}</span><StatusBadge status={r.status} /></div>
                  <p className="muted mt-1">{r.notes}</p>
                  {r.status === 'pending' && <div className="mt-2 flex gap-2"><button type="button" className="btn btn-sm btn-teal" onClick={() => decide(r.id, 'approved_research')}>{t('common.approve')}</button><button type="button" className="btn btn-sm btn-danger" onClick={() => decide(r.id, 'returned')}>{t('common.return')}</button></div>}
                </div>
              ))}
              {reviews.length === 0 && <Empty text={t('common.noRecords')} />}
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}
