import { useMemo } from 'react';
import { Activity, BarChart3, BedDouble, CalendarClock, ClipboardList, Package, Users } from 'lucide-react';
import Chart from '../components/Chart';
import { Suspense, lazy } from 'react';
const HospitalNetwork3D = lazy(() => import('../components/HospitalNetwork3D'));
function TwinFallback() { return <div className="panel p-6 text-sm muted">Loading 3D twin…</div>; }
import { PageHeader, Panel, StatCard, Badge, Banner } from '../components/ui';
import { useApp } from '../state';

export default function ExecutiveDashboard() {
  const { data, t } = useApp();
  const a = data?.analytics;
  const k = a?.kpis || {};
  const depts = data?.departments || [];
  const staff = data?.staff || [];
  const agents = data?.agents || [];

  const bedSeries = useMemo(() => ({
    tooltip: { trigger: 'axis' },
    grid: { left: 28, right: 14, top: 20, bottom: 24, containLabel: true },
    xAxis: { type: 'category', data: (a?.last14 || []).map((x: any) => x.date.slice(5)) },
    yAxis: { type: 'value', min: 40, max: 100, name: '%' },
    series: [{ type: 'line', smooth: true, symbol: 'circle', symbolSize: 6, lineStyle: { width: 3, color: '#1668e3' }, areaStyle: { color: 'rgba(22,104,227,0.14)' }, data: (a?.last14 || []).map((x: any) => x.bed) }],
  }), [a]);

  const deptSeries = useMemo(() => ({
    tooltip: { trigger: 'axis' },
    grid: { left: 10, right: 10, top: 20, bottom: 60, containLabel: true },
    xAxis: { type: 'category', data: depts.map((d: any) => (langLabel(d, 'name'))), axisLabel: { rotate: 30, interval: 0 } },
    yAxis: { type: 'value', max: 100 },
    series: [{ type: 'bar', data: depts.map((d: any) => d.kpi_score), itemStyle: { color: '#0b9f93', borderRadius: [6, 6, 0, 0] } }],
  }), [depts]);

  if (!data) return <div className="panel p-6">{t('common.loading')}</div>;

  return (
    <>
      <PageHeader titleKey="page.dashboard.title" subtitleKey="page.dashboard.subtitle" icon={Activity} actions={<Badge tone="teal">{t('common.syntheticDemo')}</Badge>} />
      <Panel className="mb-5 overflow-hidden p-0">
        <div className="grid gap-0 lg:grid-cols-[1.1fr_1fr]">
          <div className="p-5 md:p-6">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[var(--teal)]"><span className="live-dot" />{t('dashboard.liveDemo')}</div>
            <h2 className="font-display mt-3 text-2xl font-bold leading-tight md:text-3xl">{t('dashboard.heroTitle')}</h2>
            <p className="muted mt-3 max-w-xl text-sm leading-relaxed">{t('dashboard.heroText')}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <span className="chip">{t('dashboard.chip1')}</span>
              <span className="chip">{t('dashboard.chip2')}</span>
              <span className="chip">{t('dashboard.chip3')}</span>
            </div>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div><p className="muted text-[0.68rem] font-semibold uppercase">{t('dashboard.departments')}</p><p className="kpi-value">{depts.length}</p></div>
              <div><p className="muted text-[0.68rem] font-semibold uppercase">{t('dashboard.staff')}</p><p className="kpi-value">{staff.length}</p></div>
              <div><p className="muted text-[0.68rem] font-semibold uppercase">{t('dashboard.appointments')}</p><p className="kpi-value">{k.appointmentsTotal || 0}</p></div>
              <div><p className="muted text-[0.68rem] font-semibold uppercase">{t('dashboard.lowStock')}</p><p className="kpi-value">{k.lowStockItems || 0}</p></div>
            </div>
          </div>
          <div className="min-h-[300px] border-t border-[var(--border)] lg:border-l lg:border-t-0">
            <Suspense fallback={<TwinFallback />}><HospitalNetwork3D height={330} /></Suspense>
          </div>
        </div>
      </Panel>

      <div className="stagger mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard index={0} icon={BedDouble} label={t('dashboard.bedOccupancy')} value={`${k.avgBedOccupancyPct ?? 0}%`} hint={t('dashboard.bedHint')} tone="brand" />
        <StatCard index={1} icon={Users} label={t('dashboard.opdVisits')} value={k.opdVisitsTotal ?? 0} hint={t('dashboard.opdHint')} tone="teal" />
        <StatCard index={2} icon={Package} label={t('dashboard.equipmentUse')} value={`${k.avgEquipmentUtilizationPct ?? 0}%`} hint={t('dashboard.equipmentHint')} tone="violet" />
        <StatCard index={3} icon={ClipboardList} label={t('dashboard.noShowRate')} value={`${k.avgNoShowRatePct ?? 0}%`} hint={t('dashboard.noShowHint')} tone="warn" />
      </div>

      <div className="mb-5 grid gap-4 xl:grid-cols-2">
        <Panel className="p-4 md:p-5">
          <div className="mb-3 flex items-center justify-between"><h3 className="font-display text-base font-bold">{t('dashboard.trendTitle')}</h3><Badge tone="info">{t('common.last14')}</Badge></div>
          <Chart option={bedSeries} height={250} />
        </Panel>
        <Panel className="p-4 md:p-5">
          <div className="mb-3 flex items-center justify-between"><h3 className="font-display text-base font-bold">{t('dashboard.deptTitle')}</h3><Badge tone="teal">{t('dashboard.kpiScore')}</Badge></div>
          <Chart option={deptSeries} height={250} />
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
        <Panel className="p-4 md:p-5">
          <h3 className="font-display mb-3 text-base font-bold">{t('dashboard.activityTitle')}</h3>
          <div className="space-y-2">
            {(data.auditEvents || []).slice(0, 8).map((e: any) => (
              <div key={e.id} className="flex items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
                <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[var(--brand)]" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold">{e.actor}</span>
                    <Badge tone="muted">{e.action.replace(/_/g, ' ')}</Badge>
                    <span className="muted">{new Date(e.created_at).toLocaleString()}</span>
                  </div>
                  <p className="muted mt-1 text-xs leading-relaxed">{e.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </Panel>
        <Panel className="p-4 md:p-5">
          <h3 className="font-display mb-3 text-base font-bold">{t('dashboard.restrictedTitle')}</h3>
          <div className="space-y-3 text-sm">
            <Banner tone="info">{t('dashboard.restrictedText')}</Banner>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
              <p className="font-semibold">{t('dashboard.agentCount')}</p>
              <p className="muted mt-1 text-xs">{agents.length} {t('dashboard.agentCountHint')}</p>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
              <p className="font-semibold">{t('dashboard.regCount')}</p>
              <p className="muted mt-1 text-xs">{data.regulatoryProfiles?.length || 0} {t('dashboard.regCountHint')}</p>
            </div>
          </div>
        </Panel>
      </div>
    </>
  );
}

function langLabel(row: any, base: string) {
  return row?.[`${base}_ar`] || row?.[`${base}_en`] || '';
}

