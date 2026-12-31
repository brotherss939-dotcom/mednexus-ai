import { useMemo, useState } from 'react';
import { FileText, Search } from 'lucide-react';
import { PageHeader, Panel, Badge, StatusBadge, Empty, Field, Banner } from '../components/ui';
import { useApp } from '../state';

export default function Records() {
  const { data, t, lang } = useApp();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const docs = data?.documents || [];
  const access = data?.documentAccess || [];
  const consents = data?.consents || [];
  const patients = data?.patients || [];
  const categories = useMemo(() => ['all', ...Array.from(new Set(docs.map((d: any) => d.category)))], [docs]);
  const filtered = useMemo(() => docs.filter((d: any) => (cat === 'all' || d.category === cat) && (!q || `${d.title} ${d.title_ar} ${d.category}`.toLowerCase().includes(q.toLowerCase()))), [docs, q, cat]);
  if (!data) return <div className="panel p-6">{t('common.loading')}</div>;

  return (
    <>
      <PageHeader titleKey="page.records.title" subtitleKey="page.records.subtitle" icon={FileText} />
      <Banner tone="info">{t('records.demoOnly')}</Banner>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_360px]">
        <Panel className="p-4">
          <div className="mb-3 flex flex-col gap-2 md:flex-row">
            <div className="relative flex-1"><Search size={15} className="absolute start-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" /><input className="input ps-9" placeholder={t('records.search')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <select className="input md:w-48" value={cat} onChange={(e) => setCat(e.target.value)}>{categories.map((c: any) => <option key={c} value={c}>{c === 'all' ? t('common.all') : c}</option>)}</select>
          </div>
          <div className="table-wrap"><table className="data-table"><thead><tr><th>{t('records.document')}</th><th>{t('common.category')}</th><th>{t('records.size')}</th><th>{t('common.status')}</th><th>{t('records.patient')}</th></tr></thead><tbody>
            {filtered.map((d: any) => (
              <tr key={d.id}><td className="font-semibold">{lang === 'ar' ? d.title_ar : d.title}<div className="muted mono">{d.storage_ref}</div></td><td>{d.category}</td><td>{d.size_kb} KB</td><td><StatusBadge status={d.status} /></td><td>{d.patient_id ? patients.find((p:any)=>p.id===d.patient_id)?.mrn : '—'}</td></tr>
            ))}
          </tbody></table></div>
          {filtered.length === 0 && <Empty text={t('common.noRecords')} />}
        </Panel>
        <div className="space-y-4">
          <Panel className="p-4">
            <h3 className="font-display mb-3 text-base font-bold">{t('records.accessHistory')}</h3>
            <div className="space-y-2">{access.slice(0, 12).map((a: any) => (
              <div key={a.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs">
                <div className="flex items-center justify-between gap-2"><span className="font-semibold">{a.accessed_by}</span><Badge tone="muted">{a.action}</Badge></div>
                <p className="muted mt-1">{lang === 'ar' ? a.document_title_ar : a.document_title} · {a.purpose}</p>
                <p className="muted mt-1">{new Date(a.accessed_at).toLocaleString()}</p>
              </div>
            ))}</div>
          </Panel>
          <Panel className="p-4">
            <h3 className="font-display mb-3 text-base font-bold">{t('records.consent')}</h3>
            <div className="space-y-2">{consents.slice(0, 12).map((c: any) => (
              <div key={c.id} className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs">
                <div><p className="font-semibold">{lang === 'ar' ? c.patient_name_ar : c.patient_name_en} · {c.purpose}</p><p className="muted">{c.granted_at || t('records.notGranted')}</p></div>
                <StatusBadge status={c.status} />
              </div>
            ))}</div>
          </Panel>
        </div>
      </div>
    </>
  );
}
