import { useState } from 'react';
import { Settings as SettingsIcon, UserCog } from 'lucide-react';
import { PageHeader, Panel, Badge, Empty } from '../components/ui';
import { useApp } from '../state';

export default function Settings() {
  const { data, t, lang, theme, setTheme, setLang } = useApp();
  const org = data?.org;
  const users = data?.users || [];
  if (!data) return <div className="panel p-6">{t('common.loading')}</div>;

  return (
    <>
      <PageHeader titleKey="page.settings.title" subtitleKey="page.settings.subtitle" icon={SettingsIcon} />
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Panel className="p-4">
          <h3 className="font-display mb-3 text-base font-bold">{t('settings.org')}</h3>
          <div className="space-y-2 text-sm">
            <Row label={t('settings.name')} value={lang === 'ar' ? org.name_ar : org.name_en} />
            <Row label={t('settings.slug')} value={org.slug} />
            <Row label={t('settings.country')} value={org.country_code} />
            <Row label={t('settings.city')} value={org.city} />
            <Row label={t('settings.dataRegion')} value={org.data_region} />
            <Row label={t('settings.beds')} value={org.bed_count} />
            <Row label={t('settings.demo')} value={org.is_demo ? t('common.yes') : t('common.no')} />
          </div>
        </Panel>
        <Panel className="p-4">
          <h3 className="font-display mb-3 text-base font-bold">{t('settings.preferences')}</h3>
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-sm">
              <span>{t('settings.language')}</span>
              <div className="flex gap-2"><button type="button" className={`btn btn-sm ${lang === 'en' ? 'btn-primary' : ''}`} onClick={() => setLang('en')}>English</button><button type="button" className={`btn btn-sm ${lang === 'ar' ? 'btn-primary' : ''}`} onClick={() => setLang('ar')}>العربية</button></div>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-sm">
              <span>{t('settings.theme')}</span>
              <div className="flex gap-2"><button type="button" className={`btn btn-sm ${theme === 'light' ? 'btn-primary' : ''}`} onClick={() => setTheme('light')}>{t('common.light')}</button><button type="button" className={`btn btn-sm ${theme === 'dark' ? 'btn-primary' : ''}`} onClick={() => setTheme('dark')}>{t('common.dark')}</button></div>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs">
              <p className="font-semibold">{t('settings.apiBase')}</p>
              <p className="mono mt-1">{(import.meta as any).env?.VITE_API_BASE || 'http://localhost:8787'}</p>
            </div>
          </div>
        </Panel>
      </div>
      <Panel className="mt-4 p-4">
        <h3 className="font-display mb-3 text-base font-bold">{t('settings.users')}</h3>
        <div className="table-wrap"><table className="data-table"><thead><tr><th>{t('common.name')}</th><th>{t('common.email')}</th><th>{t('settings.role')}</th><th>{t('settings.tenant')}</th></tr></thead><tbody>
          {users.map((u: any) => <tr key={u.id}><td className="font-semibold">{u.name}</td><td className="mono text-xs">{u.email}</td><td>{u.role}</td><td>{u.org_slug}</td></tr>)}
        </tbody></table></div>
        <p className="muted mt-3 text-xs">{t('settings.demoPassword')}</p>
      </Panel>
      <Panel className="mt-4 p-4">
        <h3 className="font-display mb-3 text-base font-bold">{t('settings.docs')}</h3>
        <p className="muted text-sm">{t('settings.docsText')}</p>
      </Panel>
    </>
  );
}
function Row({ label, value }: any) { return <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3"><span className="muted text-xs">{label}</span><span className="font-semibold text-sm">{String(value ?? '—')}</span></div>; }
