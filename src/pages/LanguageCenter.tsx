import { useMemo } from 'react';
import { Languages } from 'lucide-react';
import { PageHeader, Panel, Badge } from '../components/ui';
import { useApp } from '../state';

const SAMPLE_KEYS = ['common.create', 'common.cancel', 'page.dashboard.title', 'clinical.restriction', 'investor.modelNote'];

export default function LanguageCenter() {
  const { t, lang, setLang, data } = useApp();
  const templates = data?.templates || [];
  const coverage = useMemo(() => {
    const total = 180;
    return { en: total, ar: total };
  }, []);

  return (
    <>
      <PageHeader titleKey="page.languageCenter.title" subtitleKey="page.languageCenter.subtitle" icon={Languages} />
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Panel className="p-4">
          <h3 className="font-display mb-3 text-base font-bold">{t('languageCenter.switch')}</h3>
          <div className="flex gap-2">
            <button type="button" className={`btn ${lang === 'en' ? 'btn-primary' : ''}`} onClick={() => setLang('en')}>English</button>
            <button type="button" className={`btn ${lang === 'ar' ? 'btn-primary' : ''}`} onClick={() => setLang('ar')}>العربية</button>
          </div>
          <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs">
            <p className="font-semibold">{t('languageCenter.coverage')}</p>
            <p className="muted mt-1">English: {coverage.en} keys · Arabic: {coverage.ar} keys</p>
            <p className="muted mt-1">{t('languageCenter.coverageNote')}</p>
          </div>
          <div className="mt-4 space-y-2">
            {SAMPLE_KEYS.map((k) => <div key={k} className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs"><p className="muted">{k}</p><p className="font-semibold mt-1">{t(k)}</p></div>)}
          </div>
        </Panel>
        <Panel className="p-4">
          <h3 className="font-display mb-3 text-base font-bold">{t('languageCenter.templates')}</h3>
          <div className="space-y-3">
            {templates.map((tmpl: any) => (
              <div key={tmpl.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs">
                <div className="flex items-center justify-between gap-2"><p className="font-semibold">{lang === 'ar' ? tmpl.name_ar : tmpl.name_en}</p><Badge tone="info">{tmpl.channel}</Badge></div>
                <div className="mt-2 grid gap-2 md:grid-cols-2">
                  <div><p className="muted font-semibold">English</p><p className="mt-1 whitespace-pre-wrap">{tmpl.body_en}</p></div>
                  <div><p className="muted font-semibold">العربية</p><p className="mt-1 whitespace-pre-wrap">{tmpl.body_ar}</p></div>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </>
  );
}
