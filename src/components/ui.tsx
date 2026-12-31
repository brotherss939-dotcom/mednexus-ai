import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useApp } from '../state';

export function Panel({ children, className = '', glass = false }: { children: ReactNode; className?: string; glass?: boolean }) {
  return <section className={`${glass ? 'panel-glass' : 'panel'} ${className}`}>{children}</section>;
}

export function PageHeader({ titleKey, subtitleKey, icon: Icon, actions }: { titleKey: string; subtitleKey?: string; icon?: LucideIcon; actions?: ReactNode }) {
  const { t } = useApp();
  return (
    <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <div className="flex items-center gap-2.5">
          {Icon && <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand)]"><Icon size={18} /></span>}
          <h1 className="font-display text-2xl font-bold leading-tight md:text-[1.7rem]">{t(titleKey)}</h1>
        </div>
        {subtitleKey && <p className="muted mt-2 max-w-3xl text-sm leading-relaxed">{t(subtitleKey)}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const toneClass: Record<string, string> = {
  ok: 'badge-ok', warn: 'badge-warn', danger: 'badge-danger', info: 'badge-info', teal: 'badge-teal', muted: 'badge-muted',
};

export function Badge({ children, tone = 'muted' }: { children: ReactNode; tone?: keyof typeof toneClass | string }) {
  return <span className={`badge ${toneClass[tone] ?? 'badge-muted'}`}>{children}</span>;
}

const statusTone: Record<string, string> = {
  done: 'ok', approved: 'ok', approved_research: 'ok', complete: 'ok', confirmed: 'ok', implemented: 'ok', success: 'ok', granted: 'ok', operational: 'ok', resolved: 'ok',
  in_progress: 'info', in_review: 'info', pending: 'warn', pending_approval: 'warn', requested: 'warn', open: 'warn', new: 'warn', assessment: 'warn', in_review_reg: 'info',
  failed: 'danger', rejected: 'danger', withdrawn: 'danger', offline: 'danger', critical: 'danger', high: 'danger', escalated: 'danger',
  ready_to_submit: 'info', preparing: 'info', protocol_ready: 'info', contained: 'warn', maintenance: 'warn', completed: 'teal', verified: 'ok', closed: 'muted', not_connected: 'muted', not_started: 'muted', cancelled: 'muted',
};

export function StatusBadge({ status }: { status: string }) {
  const { t } = useApp();
  const label = t(`status.${status}`);
  return <Badge tone={statusTone[status] ?? 'muted'}>{label === `status.${status}` ? status.replace(/_/g, ' ') : label}</Badge>;
}

export function StatCard({ label, value, hint, icon: Icon, tone = 'brand', index = 0, suffix }: { label: string; value: string | number; hint?: string; icon?: LucideIcon; tone?: 'brand' | 'teal' | 'violet' | 'warn' | 'danger' | 'ok'; index?: number; suffix?: string }) {
  const colors: Record<string, string> = {
    brand: 'bg-[var(--brand-soft)] text-[var(--brand)]', teal: 'bg-[var(--teal-soft)] text-[var(--teal)]', violet: 'bg-[var(--surface-3)] text-[var(--violet)]',
    warn: 'bg-[var(--warn-soft)] text-[var(--warn)]', danger: 'bg-[var(--danger-soft)] text-[var(--danger)]', ok: 'bg-[var(--ok-soft)] text-[var(--ok)]',
  };
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: Math.min(index * 0.05, 0.3) }} className="panel p-4 md:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="muted text-[0.72rem] font-semibold uppercase tracking-wide">{label}</p>
          <p className="kpi-value mt-2">{value}<span className="text-base font-semibold text-[var(--muted)]">{suffix}</span></p>
          {hint && <p className="muted mt-1.5 text-xs leading-relaxed">{hint}</p>}
        </div>
        {Icon && <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${colors[tone]}`}><Icon size={19} /></span>}
      </div>
    </motion.div>
  );
}

export function Tabs({ tabs, active, onChange }: { tabs: Array<{ id: string; label: string }>; active: string; onChange: (id: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-1.5">
      {tabs.map((tab) => (
        <button key={tab.id} type="button" className={`tab ${active === tab.id ? 'active' : ''}`} onClick={() => onChange(tab.id)}>{tab.label}</button>
      ))}
    </div>
  );
}

export function Banner({ tone = 'warn', children, title }: { tone?: 'warn' | 'danger' | 'info' | 'ok'; children: ReactNode; title?: string }) {
  return (
    <div className={`banner banner-${tone}`} role={tone === 'danger' ? 'alert' : 'note'}>
      {title && <p className="mb-0.5 font-semibold">{title}</p>}
      {children}
    </div>
  );
}

export function Empty({ text }: { text: string }) {
  return <div className="muted rounded-xl border border-dashed border-[var(--border)] p-6 text-center text-sm">{text}</div>;
}

export function Progress({ value, tone = 'brand' }: { value: number; tone?: 'brand' | 'warn' | 'danger' | 'ok' }) {
  const bg: Record<string, string> = { brand: '', warn: 'linear-gradient(90deg,#d98a0b,#f0b04a)', danger: 'linear-gradient(90deg,#c93445,#ff7b88)', ok: 'linear-gradient(90deg,#0b8f6a,#25d0bf)' };
  return <div className="progress"><span style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: bg[tone] || undefined }} /></div>;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="block"><span className="label">{label}</span>{children}{hint && <span className="muted mt-1 block text-[0.7rem] leading-relaxed">{hint}</span>}</label>;
}

export function Select({ value, onChange, options, className = '' }: { value: string; onChange: (v: string) => void; options: Array<{ value: string; label: string }>; className?: string }) {
  return (
    <select className={`input ${className}`} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function localizeName(row: any, lang: string, base = 'name'): string {
  if (!row) return '';
  return (lang === 'ar' && row[`${base}_ar`]) || row[`${base}_en`] || row[base] || '';
}
