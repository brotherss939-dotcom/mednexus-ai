import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity, BarChart3, Bot, BrainCircuit, Building2, CalendarClock, ChevronRight, ClipboardList, FileHeart, FileText, FlaskConical,
  Globe2, HeartPulse, Languages, LayoutDashboard, Menu, Moon, Network, RefreshCw, ScanLine, Search, Settings, ShieldCheck, Sparkles, Sun, X,
} from 'lucide-react';
import { useApp } from '../state';

export const NAV_GROUPS = [
  { key: 'group.overview', items: [{ to: '/', key: 'nav.dashboard', icon: LayoutDashboard, end: true }] },
  { key: 'group.operations', items: [
    { to: '/hospital-os', key: 'nav.hospitalOs', icon: Building2 },
    { to: '/patient-connect', key: 'nav.patientConnect', icon: CalendarClock },
    { to: '/scribe', key: 'nav.scribe', icon: FileHeart },
    { to: '/records', key: 'nav.records', icon: FileText },
  ] },
  { key: 'group.intelligence', items: [
    { to: '/predict', key: 'nav.predict', icon: BrainCircuit },
    { to: '/analytics', key: 'nav.analytics', icon: BarChart3 },
  ] },
  { key: 'group.ai', items: [
    { to: '/research', key: 'nav.research', icon: FlaskConical },
    { to: '/agents', key: 'nav.agents', icon: Bot },
    { to: '/clinical', key: 'nav.clinical', icon: HeartPulse },
    { to: '/imaging', key: 'nav.imaging', icon: ScanLine },
  ] },
  { key: 'group.governance', items: [
    { to: '/compliance', key: 'nav.compliance', icon: ShieldCheck },
    { to: '/security', key: 'nav.security', icon: Network },
    { to: '/integrations', key: 'nav.integrations', icon: Globe2 },
  ] },
  { key: 'group.growth', items: [{ to: '/investor', key: 'nav.investor', icon: Sparkles }] },
  { key: 'group.system', items: [
    { to: '/settings', key: 'nav.settings', icon: Settings },
    { to: '/language', key: 'nav.language', icon: Languages },
    { to: '/docs', key: 'nav.docs', icon: ClipboardList },
  ] },
];

function Brand() {
  const { t } = useApp();
  return (
    <div className="flex items-center gap-3 px-3 py-4">
      <div className="relative grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#1668e3] to-[#0b9f93] text-white shadow-lg shadow-blue-900/30">
        <Activity size={20} strokeWidth={2.4} />
        <span className="absolute -end-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--nav)] bg-[#3ee0cf]" />
      </div>
      <div className="min-w-0">
        <p className="font-display text-[0.95rem] font-bold leading-tight text-white">MEDNEXUS <span className="text-[#4fd8cc]">AI</span></p>
        <p className="truncate text-[0.63rem] font-medium tracking-wide text-[var(--nav-muted)]">{t('brand.tagline')}</p>
      </div>
    </div>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { t, data } = useApp();
  return (
    <div className="flex h-full flex-col">
      <Brand />
      <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label={t('nav.primary')}>
        {NAV_GROUPS.map((group) => (
          <div key={group.key}>
            <p className="nav-group">{t(group.key)}</p>
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <NavLink key={item.to} to={item.to} end={(item as any).end} onClick={onNavigate} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                  <item.icon size={16} strokeWidth={2} className="shrink-0" />
                  <span className="truncate">{t(item.key)}</span>
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="border-t border-white/10 px-3 py-3">
        <div className="rounded-xl border border-white/10 bg-white/5 p-3">
          <div className="flex items-center gap-2 text-[0.68rem] font-semibold text-[#7ee9df]"><span className="live-dot" /> {t('common.syntheticDemo')}</div>
          <p className="mt-1.5 text-[0.66rem] leading-relaxed text-[var(--nav-muted)]">{t('common.demoFooter')}</p>
          <div className="mt-2 flex items-center justify-between text-[0.62rem] text-[var(--nav-muted)]">
            <span>v1.0.0 MVP</span>
            <span>{data?.org?.currency || 'AED'} · {data?.org?.country_code || 'AE'}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Layout() {
  const { t, lang, setLang, theme, toggleTheme, refresh, loading, data, toasts } = useApp();
  const [open, setOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const location = useLocation();
  useEffect(() => { setOpen(false); }, [location.pathname]);
  useEffect(() => { document.body.style.overflow = open ? 'hidden' : ''; return () => { document.body.style.overflow = ''; }; }, [open]);

  const flat = NAV_GROUPS.flatMap((g) => g.items);
  const current = flat.find((i: any) => (i.end ? location.pathname === i.to : location.pathname.startsWith(i.to))) || flat[0];

  const doRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 start-0 z-40 hidden w-72 flex-col bg-[linear-gradient(180deg,var(--nav),var(--nav-2))] lg:flex">
        <SidebarContent />
      </aside>

      <AnimatePresence>
        {open && (
          <>
            <motion.div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside className="fixed inset-y-0 start-0 z-[60] flex w-[85vw] max-w-[19rem] flex-col bg-[linear-gradient(180deg,var(--nav),var(--nav-2))] shadow-2xl lg:hidden" initial={{ x: 'var(--drawer-from, -100%)' }} animate={{ x: 0 }} exit={{ x: 'var(--drawer-from, -100%)' }} transition={{ type: 'tween', duration: 0.22 }}>
              <button type="button" onClick={() => setOpen(false)} className="absolute end-3 top-4 z-10 grid h-9 w-9 place-items-center rounded-xl bg-white/10 text-white" aria-label={t('common.close')}><X size={18} /></button>
              <SidebarContent onNavigate={() => setOpen(false)} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="lg:ps-72">
        <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--glass)] backdrop-blur-xl">
          <div className="flex h-16 items-center gap-2 px-3 md:px-6">
            <button type="button" onClick={() => setOpen(true)} className="btn btn-ghost btn-sm lg:hidden" aria-label={t('common.openMenu')}><Menu size={19} /></button>
            <div className="flex min-w-0 items-center gap-2">
              <current.icon size={16} className="hidden text-[var(--brand)] sm:block" />
              <span className="font-display truncate text-sm font-semibold">{t(current.key)}</span>
              <ChevronRight size={14} className="hidden text-[var(--muted)] rtl:hidden sm:block" />
              <span className="muted hidden truncate text-xs xl:block">{data?.org ? (lang === 'ar' ? data.org.name_ar : data.org.name_en) : ''}</span>
            </div>
            <div className="ms-auto flex items-center gap-1.5">
              <span className="badge badge-teal hidden md:inline-flex"><span className="live-dot" />{t('common.syntheticDemo')}</span>
              <button type="button" onClick={() => setLang(lang === 'en' ? 'ar' : 'en')} className="btn btn-sm" aria-label={t('common.switchLanguage')}>
                <Languages size={14} />{lang === 'en' ? 'العربية' : 'English'}
              </button>
              <button type="button" onClick={toggleTheme} className="btn btn-ghost btn-sm h-8 w-8 !p-0" aria-label={theme === 'dark' ? t('common.lightMode') : t('common.darkMode')}>
                {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
              </button>
              <button type="button" onClick={doRefresh} className="btn btn-ghost btn-sm hidden h-8 w-8 !p-0 sm:inline-flex" aria-label={t('common.refresh')} title={t('common.refresh')}>
                <RefreshCw size={15} className={refreshing || loading ? 'spin' : ''} />
              </button>
              <div className="ms-1 hidden h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-[var(--brand)] to-[var(--teal)] text-[0.68rem] font-bold text-white sm:grid" title={t('common.demoUser')}>DA</div>
            </div>
          </div>
          {data && (
            <div className="flex items-center gap-2 overflow-x-auto border-t border-[var(--border)] px-3 py-1.5 text-[0.66rem] text-[var(--muted)] md:px-6">
              <span className="inline-flex shrink-0 items-center gap-1"><Search size={11} />{t('common.searchHint')}</span>
              <span className="text-[var(--border)]">•</span>
              <span className="shrink-0">{t('common.dataUpdated')}: {new Date(data.generatedAt).toLocaleTimeString(lang === 'ar' ? 'ar-AE' : 'en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
              <span className="text-[var(--border)]">•</span>
              <span className="shrink-0">{t('common.noRegistration')}</span>
            </div>
          )}
        </header>

        <main className="page-pad min-h-[calc(100vh-6rem)]">
          <AnimatePresence mode="wait">
            <motion.div key={location.pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.22 }}>
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
        <footer className="muted border-t border-[var(--border)] px-4 py-4 text-center text-[0.68rem] leading-relaxed md:px-6">
          MEDNEXUS AI · {t('common.footerDisclaimer')}
        </footer>
      </div>

      <div className="pointer-events-none fixed bottom-4 end-4 z-[100] flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2">
        <AnimatePresence>
          {toasts.map((item) => (
            <motion.div key={item.id} initial={{ opacity: 0, y: 12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }} className="pointer-events-auto rounded-xl border px-3.5 py-2.5 text-sm shadow-2xl backdrop-blur-lg" style={{
              background: item.kind === 'error' ? 'var(--danger-soft)' : item.kind === 'ok' ? 'var(--ok-soft)' : 'var(--surface)', color: 'var(--text)', borderColor: 'var(--border)',
            }} role={item.kind === 'error' ? 'alert' : 'status'}>
              {item.message}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
