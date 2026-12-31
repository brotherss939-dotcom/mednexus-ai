import { useMemo, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { api, PUBLIC } from '../api';
import { PageHeader, Panel, Badge, StatusBadge, Empty, Field, Select, Tabs, Banner } from '../components/ui';
import { useApp } from '../state';

export default function Compliance() {
  const { data, t, toast, refresh, lang } = useApp();
  const profiles = data?.regulatoryProfiles || [];
  const items = data?.regulatoryItems || [];
  const evidence = data?.regulatoryEvidence || [];
  const [country, setCountry] = useState(profiles[0]?.country_code || 'AE');
  const [newEvidence, setNewEvidence] = useState({ itemId: '', title: '', reference: '', note: '' });
  const profile = profiles.find((p: any) => p.country_code === country);
  const countryItems = items.filter((i: any) => i.country_code === country);

  const updateProfile = async (patch: any) => {
    try { await api(`${PUBLIC}/regulatory/profile/${country}`, { method: 'PATCH', body: patch }); await refresh(); toast(t('compliance.saved'), 'ok'); }
    catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
  };

  const updateItem = async (id: number, status: string) => {
    try { await api(`${PUBLIC}/regulatory/items/${id}`, { method: 'PATCH', body: { status } }); await refresh(); toast(t('compliance.itemUpdated'), 'ok'); }
    catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
  };

  const addEvidence = async () => {
    if (!newEvidence.itemId || !newEvidence.title) { toast(t('common.required'), 'error'); return; }
    try {
      await api(`${PUBLIC}/regulatory/evidence`, { method: 'POST', body: { country_code: country, item_id: Number(newEvidence.itemId), title: newEvidence.title, reference: newEvidence.reference, note: newEvidence.note, uploaded_by: 'Demo compliance lead' } });
      setNewEvidence({ itemId: '', title: '', reference: '', note: '' });
      await refresh();
      toast(t('compliance.evidenceAdded'), 'ok');
    } catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
  };

  const verifyEvidence = async (id: number) => {
    try { await api(`${PUBLIC}/regulatory/evidence/${id}/verify`, { method: 'POST', body: { verifiedBy: 'Demo compliance lead' } }); await refresh(); toast(t('compliance.evidenceVerified'), 'ok'); }
    catch (e) { toast(e instanceof Error ? e.message : t('common.error'), 'error'); }
  };

  if (!data) return <div className="panel p-6">{t('common.loading')}</div>;

  return (
    <>
      <PageHeader titleKey="page.compliance.title" subtitleKey="page.compliance.subtitle" icon={ShieldCheck} />
      <Banner tone="warn">{t('compliance.restriction')}</Banner>
      <div className="mt-4 flex flex-wrap gap-2">{profiles.map((p: any) => <button key={p.country_code} type="button" onClick={() => setCountry(p.country_code)} className={`btn btn-sm ${country === p.country_code ? 'btn-primary' : ''}`}>{lang === 'ar' ? p.country_ar : p.country_en}</button>)}</div>
      {profile && (
        <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_360px]">
          <div className="space-y-4">
            <Panel className="p-4">
              <div className="mb-3 flex items-center justify-between gap-2"><h3 className="font-display text-base font-bold">{lang === 'ar' ? profile.country_ar : profile.country_en}</h3><StatusBadge status={profile.status} /></div>
              <div className="grid gap-3 md:grid-cols-2">
                <Field label={t('compliance.intendedUse')}><textarea className="input" defaultValue={profile.intended_use} onBlur={(e) => updateProfile({ intendedUse: e.target.value })} /></Field>
                <Field label={t('compliance.classification')}><input className="input" defaultValue={profile.classification} onBlur={(e) => updateProfile({ classification: e.target.value })} /></Field>
                <Field label={t('compliance.localRep')}><input className="input" defaultValue={profile.local_representative} onBlur={(e) => updateProfile({ localRepresentative: e.target.value })} /></Field>
                <Field label={t('compliance.consultant')}><input className="input" defaultValue={profile.consultant_name} onBlur={(e) => updateProfile({ consultantName: e.target.value })} /></Field>
                <Field label={t('compliance.consultantNotes')}><textarea className="input" defaultValue={profile.consultant_notes} onBlur={(e) => updateProfile({ consultantNotes: e.target.value })} /></Field>
                <Field label={t('compliance.openQuestions')}><textarea className="input" defaultValue={profile.open_questions} onBlur={(e) => updateProfile({ openQuestions: e.target.value })} /></Field>
                <Field label={t('compliance.dataLocation')}><input className="input" defaultValue={profile.data_location} onBlur={(e) => updateProfile({ dataLocation: e.target.value })} /></Field>
                <Field label={t('compliance.status')}><Select value={profile.status} onChange={(v) => updateProfile({ status: v })} options={[{ value: 'not_started', label: t('status.not_started') }, { value: 'in_progress', label: t('status.in_progress') }, { value: 'consultant_review', label: t('status.consultant_review') }, { value: 'submitted', label: t('status.submitted') }]} /></Field>
              </div>
              <div className="mt-3"><p className="muted text-xs">{t('compliance.authorities')}: {profile.authorities.join(', ')}</p><p className="muted text-xs">{t('compliance.updated')}: {profile.updated_at}</p></div>
            </Panel>
            <Panel className="p-4">
              <h3 className="font-display mb-3 text-base font-bold">{t('compliance.checklist')}</h3>
              <div className="space-y-2">
                {countryItems.map((item: any) => (
                  <div key={item.id} className="flex flex-col gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 md:flex-row md:items-center md:justify-between">
                    <div><p className="font-semibold text-sm">{lang === 'ar' ? item.title_ar : item.title_en}</p><p className="muted text-xs">{item.category}</p></div>
                    <Select value={item.status} onChange={(v) => updateItem(item.id, v)} options={[{ value: 'not_started', label: t('status.not_started') }, { value: 'in_progress', label: t('status.in_progress') }, { value: 'ready', label: t('status.ready') }, { value: 'blocked', label: t('status.blocked') }]} />
                  </div>
                ))}
              </div>
            </Panel>
          </div>
          <div className="space-y-4">
            <Panel className="p-4">
              <h3 className="font-display mb-3 text-base font-bold">{t('compliance.evidence')}</h3>
              <div className="space-y-2 mb-3">
                {evidence.filter((e: any) => e.country_code === country).map((e: any) => (
                  <div key={e.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs">
                    <div className="flex items-center justify-between gap-2"><span className="font-semibold">{e.title}</span><StatusBadge status={e.verified ? 'verified' : 'unverified'} /></div>
                    <p className="muted mt-1">{e.reference}</p>
                    <p className="muted mt-1">{e.note}</p>
                    {!e.verified && <button type="button" className="btn btn-sm btn-teal mt-2" onClick={() => verifyEvidence(e.id)}>{t('common.verify')}</button>}
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <Field label={t('compliance.item')}><select className="input" value={newEvidence.itemId} onChange={(e) => setNewEvidence({ ...newEvidence, itemId: e.target.value })}><option value="">{t('common.select')}</option>{countryItems.map((i: any) => <option key={i.id} value={i.id}>{lang === 'ar' ? i.title_ar : i.title_en}</option>)}</select></Field>
                <Field label={t('compliance.evidenceTitle')}><input className="input" value={newEvidence.title} onChange={(e) => setNewEvidence({ ...newEvidence, title: e.target.value })} /></Field>
                <Field label={t('compliance.reference')}><input className="input" value={newEvidence.reference} onChange={(e) => setNewEvidence({ ...newEvidence, reference: e.target.value })} /></Field>
                <Field label={t('common.notes')}><textarea className="input" value={newEvidence.note} onChange={(e) => setNewEvidence({ ...newEvidence, note: e.target.value })} /></Field>
                <button type="button" className="btn btn-primary w-full" onClick={addEvidence}>{t('compliance.addEvidence')}</button>
              </div>
            </Panel>
          </div>
        </div>
      )}
    </>
  );
}
