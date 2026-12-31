import { useMemo, useState } from 'react';
import { PlugZap } from 'lucide-react';
import { PageHeader, Panel, Badge, Empty, Banner } from '../components/ui';
import { useApp } from '../state';

export default function Integrations() {
  const { data, t, lang } = useApp();
  const integrations = data?.integrations || [];
  const [sample, setSample] = useState('SIU^S12');
  const fhirBundle = useMemo(() => JSON.stringify({
    resourceType: 'Bundle', type: 'collection', entry: (data?.patients || []).slice(0, 3).map((p: any) => ({
      resource: { resourceType: 'Patient', id: String(p.id), identifier: [{ system: 'urn:mednexus:mrn', value: p.mrn }], name: [{ text: lang === 'ar' ? p.name_ar : p.name_en }], gender: p.gender, birthDate: `${p.birth_year}-01-01` },
    })),
  }, null, 2), [data, lang]);

  if (!data) return <div className="panel p-6">{t('common.loading')}</div>;

  return (
    <>
      <PageHeader titleKey="page.integrations.title" subtitleKey="page.integrations.subtitle" icon={PlugZap} />
      <Banner tone="info">{t('integrations.restriction')}</Banner>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Panel className="p-4">
          <h3 className="font-display mb-3 text-base font-bold">{t('integrations.status')}</h3>
          <div className="space-y-2">
            {integrations.map((i: any) => (
              <div key={i.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs">
                <div><p className="font-semibold">{i.name}</p><p className="muted mt-1">{i.kind} · {i.endpoint}</p><p className="muted mt-1">{i.notes}</p></div>
                <Badge tone={i.status === 'simulated' ? 'warn' : i.status === 'planned' ? 'muted' : 'ok'}>{i.status}</Badge>
              </div>
            ))}
          </div>
        </Panel>
        <Panel className="p-4">
          <h3 className="font-display mb-3 text-base font-bold">{t('integrations.architecture')}</h3>
          <p className="muted text-sm leading-relaxed">{t('integrations.archText')}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs"><p className="font-semibold">FHIR R4</p><p className="muted mt-1">{t('integrations.fhir')}</p></div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs"><p className="font-semibold">HL7 v2</p><p className="muted mt-1">{t('integrations.hl7')}</p></div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs"><p className="font-semibold">DICOM</p><p className="muted mt-1">{t('integrations.dicom')}</p></div>
          </div>
        </Panel>
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Panel className="p-4">
          <h3 className="font-display mb-3 text-base font-bold">{t('integrations.fhirPreview')}</h3>
          <pre className="mono max-h-72 overflow-auto rounded-xl bg-[var(--surface-2)] p-3 text-[0.7rem]">{fhirBundle}</pre>
        </Panel>
        <Panel className="p-4">
          <h3 className="font-display mb-3 text-base font-bold">{t('integrations.hl7Preview')}</h3>
          <textarea className="input mono text-xs" value={sample} onChange={(e) => setSample(e.target.value)} />
          <pre className="mono mt-3 max-h-60 overflow-auto rounded-xl bg-[var(--surface-2)] p-3 text-[0.7rem]">{`MSH|^~\\&|MEDNEXUS|HOSPITAL|PACS|IMAGING|${new Date().toISOString()}||${sample}|MSG001|P|2.5\nPID|1||SYN001^^^MEDNEXUS^MR||Synthetic^Patient||19800101|F`}</pre>
          <p className="muted mt-2 text-xs">{t('integrations.hl7Note')}</p>
        </Panel>
      </div>
    </>
  );
}
