import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, MapPin } from 'lucide-react';
import { useApp } from '../state';

const NODES = [
  { id: 'KW', city: 'Kuwait City', cityAr: 'مدينة الكويت', x: 220, y: 112, currency: 'KWD', timezone: 'Asia/Kuwait', lon: 47.98, lat: 29.38 },
  { id: 'SA', city: 'Riyadh', cityAr: 'الرياض', x: 194, y: 194, currency: 'SAR', timezone: 'Asia/Riyadh', lon: 46.68, lat: 24.71 },
  { id: 'BH', city: 'Manama', cityAr: 'المنامة', x: 272, y: 167, currency: 'BHD', timezone: 'Asia/Bahrain', lon: 50.59, lat: 26.23 },
  { id: 'QA', city: 'Doha', cityAr: 'الدوحة', x: 291, y: 184, currency: 'QAR', timezone: 'Asia/Qatar', lon: 51.53, lat: 25.29 },
  { id: 'AE', city: 'Abu Dhabi', cityAr: 'أبوظبي', x: 348, y: 198, currency: 'AED', timezone: 'Asia/Dubai', lon: 54.38, lat: 24.45 },
  { id: 'AE2', country: 'AE', city: 'Dubai', cityAr: 'دبي', x: 365, y: 185, currency: 'AED', timezone: 'Asia/Dubai', lon: 55.27, lat: 25.2 },
  { id: 'OM', city: 'Muscat', cityAr: 'مسقط', x: 428, y: 214, currency: 'OMR', timezone: 'Asia/Muscat', lon: 58.41, lat: 23.59 },
  { id: 'PK', city: 'Karachi', cityAr: 'كراتشي', x: 600, y: 191, currency: '—', timezone: 'Asia/Karachi', lon: 67.0, lat: 24.86, special: true },
];
const COUNTRY_CODES = ['AE', 'SA', 'QA', 'BH', 'OM', 'KW'];

export default function GulfMap() {
  const { data, lang, t } = useApp();
  const [selected, setSelected] = useState('AE');
  const nodes = useMemo(() => NODES.map((n) => ({ ...n, country: n.country || n.id })), []);
  const active = nodes.find((n) => n.id === selected) || nodes.find((n) => n.country === selected) || nodes[0];
  const code = active.special ? 'PK' : active.country;
  const profile = data?.regulatoryProfiles?.find((p: any) => p.country_code === code);
  const accCount = data?.accelerators?.filter((a: any) => a.country_code === code)?.length ?? 0;

  const pathBetween = (a: typeof nodes[number], b: typeof nodes[number]) => {
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2 - 18;
    return `M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`;
  };
  const gulf = nodes.filter((n) => !n.special && n.id !== 'AE2');
  const ringLines = gulf.map((n, i) => pathBetween(n, gulf[(i + 1) % gulf.length]));
  const pk = nodes.find((n) => n.special)!;
  const dubai = nodes.find((n) => n.id === 'AE2')!;

  return (
    <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
      <div className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[linear-gradient(160deg,var(--surface-2),var(--surface))]">
        <div className="grid-bg absolute inset-0 opacity-50" />
        <svg viewBox="0 0 640 300" className="relative block h-auto w-full" role="img" aria-label={t('investor.mapAria')}>
          <defs>
            <linearGradient id="gulfNode" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1668e3" /><stop offset="1" stopColor="#0b9f93" /></linearGradient>
            <radialGradient id="gulfGlow" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#22d3c5" stopOpacity="0.28" /><stop offset="1" stopColor="#22d3c5" stopOpacity="0" /></radialGradient>
          </defs>
          <text x="30" y="34" fill="var(--muted)" fontSize="10" fontWeight="600" letterSpacing="1.4">{t('investor.mapLabel')}</text>
          <ellipse cx="360" cy="160" rx="290" ry="120" fill="url(#gulfGlow)" />
          {ringLines.map((d, i) => <path key={i} d={d} fill="none" stroke="var(--teal)" strokeWidth="1.2" strokeOpacity="0.34" className="flow-line" />)}
          <path d={pathBetween(pk, dubai)} fill="none" stroke="var(--brand)" strokeWidth="1.4" strokeOpacity="0.5" strokeDasharray="4 6" />
          <text x={(pk.x + dubai.x) / 2 - 28} y={(pk.y + dubai.y) / 2 - 22} fill="var(--muted)" fontSize="9" textAnchor="middle">{t('investor.mapDevBase')}</text>
          {nodes.map((n) => {
            const isActive = (n.special ? 'PK' : n.country) === code || n.id === selected;
            return (
              <g key={n.id} onClick={() => setSelected(n.id)} style={{ cursor: 'pointer' }} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setSelected(n.id); }} aria-label={lang === 'ar' ? n.cityAr : n.city}>
                <circle cx={n.x} cy={n.y} r={isActive ? 16 : 11} fill={n.special ? 'var(--violet)' : 'url(#gulfNode)'} opacity={isActive ? 0.22 : 0.1} />
                <circle cx={n.x} cy={n.y} r={isActive ? 7 : 5} fill={n.special ? 'var(--violet)' : 'url(#gulfNode)'} stroke="#fff" strokeOpacity="0.85" strokeWidth="1.4" />
                {isActive && <circle cx={n.x} cy={n.y} r="10" fill="none" stroke="var(--teal)" strokeWidth="1.2" opacity="0.8" />}
                <text x={n.x} y={n.y - 13} textAnchor="middle" fill="var(--text)" fontSize="10" fontWeight="600">{lang === 'ar' ? n.cityAr : n.city}</text>
              </g>
            );
          })}
        </svg>
        <p className="muted relative border-t border-[var(--border)] px-4 py-2.5 text-[0.7rem] leading-relaxed">{t('investor.mapDisclaimer')}</p>
      </div>

      <div className="panel-soft flex flex-col justify-between p-4">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="chip"><MapPin size={12} />{code === 'PK' ? t('investor.devBase') : t('investor.marketProfile')}</span>
            {!active.special && <span className="badge badge-warn">{t('status.assessment')}</span>}
          </div>
          <h3 className="font-display mt-3 text-xl font-bold">{active.special ? t('investor.pakistan') : (lang === 'ar' ? profile?.country_ar : profile?.country_en) || active.country}</h3>
          <p className="muted mt-1 text-xs">{lang === 'ar' ? active.cityAr : active.city}</p>
          {active.special ? (
            <p className="mt-3 text-sm leading-relaxed">{t('investor.pakistanNote')}</p>
          ) : (
            <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-xl bg-[var(--surface)] p-2.5"><dt className="muted text-[0.65rem] font-semibold uppercase">{t('common.currency')}</dt><dd className="font-semibold">{profile ? (code === 'AE' ? 'AED' : code === 'SA' ? 'SAR' : code === 'QA' ? 'QAR' : code === 'BH' ? 'BHD' : code === 'OM' ? 'OMR' : 'KWD') : active.currency}</dd></div>
              <div className="rounded-xl bg-[var(--surface)] p-2.5"><dt className="muted text-[0.65rem] font-semibold uppercase">{t('common.timezone')}</dt><dd className="font-semibold">{active.timezone}</dd></div>
              <div className="rounded-xl bg-[var(--surface)] p-2.5"><dt className="muted text-[0.65rem] font-semibold uppercase">{t('compliance.authorities')}</dt><dd className="font-semibold">{profile?.authorities?.length ?? 0}</dd></div>
              <div className="rounded-xl bg-[var(--surface)] p-2.5"><dt className="muted text-[0.65rem] font-semibold uppercase">{t('investor.accelerators')}</dt><dd className="font-semibold">{accCount}</dd></div>
            </dl>
          )}
          {!active.special && <p className="muted mt-3 text-xs leading-relaxed">{t('investor.noApprovalNote')}</p>}
        </div>
        {!active.special && (
          <Link to="/compliance" className="btn btn-sm mt-4 self-start">{t('investor.openWorkspace')} <ArrowUpRight size={13} /></Link>
        )}
        <div className="muted mt-3 flex flex-wrap gap-1.5 text-[0.65rem]">
          {COUNTRY_CODES.map((c) => <button key={c} type="button" onClick={() => setSelected(c)} className={`rounded-md border px-1.5 py-0.5 ${code === c ? 'border-[var(--brand)] text-[var(--brand)]' : 'border-[var(--border)]'}`}>{c}</button>)}
        </div>
      </div>
    </div>
  );
}
