import { useMemo } from 'react';
import { BarChart3, Download } from 'lucide-react';
import Chart from '../components/Chart';
import { PageHeader, Panel, Badge, Empty, StatCard } from '../components/ui';
import { useApp } from '../state';
import { PUBLIC } from '../api';

export default function Analytics() {
  const { data, t, lang } = useApp();
  const a = data?.analytics;
  const k = a?.kpis || {};

  const bed = useMemo(() => ({
    tooltip: { trigger: 'axis' }, legend: { data: [t('analytics.bed'), t('analytics.opd'), t('analytics.equipment')] },
    grid: { left: 30, right: 14, top: 30, bottom: 24, containLabel: true },
    xAxis: { type: 'category', data: (a?.last14 || []).map((x: any) => x.date.slice(5)) },
    yAxis: { type: 'value' },
    series: [
      { type: 'line', name: t('analytics.bed'), data: (a?.last14 || []).map((x: any) => x.bed), smooth: true, lineStyle: { width: 3, color: '#1668e3' } },
      { type: 'bar', name: t('analytics.opd'), data: (a?.last14 || []).map((x: any) => x.opd), itemStyle: { color: 'rgba(11,159,147,0.55)', borderRadius: [4, 4, 0, 0] } },
      { type: 'line', name: t('analytics.equipment'), data: (a?.last14 || []).map((x: any) => x.equipment), smooth: true, lineStyle: { width: 2, color: '#6b4de6' } },
    ],
  }), [a, t]);

  const expenses = useMemo(() => ({
    tooltip: { trigger: 'axis' }, grid: { left: 10, right: 10, top: 20, bottom: 60, containLabel: true },
    xAxis: { type: 'category', data: (a?.expenses || []).map((x: any) => lang === 'ar' ? x.name_ar : x.name_en), axisLabel: { rotate: 30, interval: 0 } },
    yAxis: { type: 'value' },
    series: [{ type: 'bar', data: (a?.expenses || []).map((x: any) => x.budget_usd), itemStyle: { color: '#1668e3', borderRadius: [6, 6, 0, 0] } }],
  }), [a, lang]);

  const status = useMemo(() => ({
    tooltip: { trigger: 'item' },
    legend: { orient: 'vertical', right: 0, top: 'center' },
    series: [{ type: 'pie', radius: ['42%', '72%'], data: (a?.apptByStatus || []).map((x: any) => ({ name: x.status, value: x.c })), label: { show: false } }],
  }), [a]);

  if (!data) return <div className="panel p-6">{t('common.loading')}</div>;

  return (
    <>
      <PageHeader titleKey="page.analytics.title" subtitleKey="page.analytics.subtitle" icon={BarChart3} actions={
        <>
          <a className="btn btn-sm" href={`${PUBLIC}/export/analytics?lang=${lang}`}><Download size={14} /> CSV {lang.toUpperCase()}</a>
        </>
      } />
      <div className="stagger mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard index={0} label={t('analytics.bed')} value={`${k.avgBedOccupancyPct ?? 0}%`} tone="brand" />
        <StatCard index={1} label={t('analytics.opdTotal')} value={k.opdVisitsTotal ?? 0} tone="teal" />
        <StatCard index={2} label={t('analytics.completion')} value={`${k.appointmentCompletionRatePct ?? 0}%`} tone="ok" />
        <StatCard index={3} label={t('analytics.lowStock')} value={k.lowStockItems ?? 0} tone="warn" />
      </div>
      <div className="mb-5 grid gap-4 xl:grid-cols-2">
        <Panel className="p-4 md:p-5"><h3 className="font-display mb-3 text-base font-bold">{t('analytics.trendTitle')}</h3><Chart option={bed} height={270} /></Panel>
        <Panel className="p-4 md:p-5"><h3 className="font-display mb-3 text-base font-bold">{t('analytics.statusTitle')}</h3><Chart option={status} height={270} /></Panel>
      </div>
      <div className="mb-5 grid gap-4 xl:grid-cols-2">
        <Panel className="p-4 md:p-5"><h3 className="font-display mb-3 text-base font-bold">{t('analytics.expenseTitle')}</h3><Chart option={expenses} height={270} /></Panel>
        <Panel className="p-4 md:p-5">
          <h3 className="font-display mb-3 text-base font-bold">{t('analytics.deptPerformance')}</h3>
          <div className="table-wrap"><table className="data-table"><thead><tr><th>{t('common.department')}</th><th>{t('analytics.kpi')}</th><th>{t('analytics.occupancy')}</th><th>{t('analytics.wait')}</th><th>{t('analytics.satisfaction')}</th></tr></thead><tbody>
            {(a?.deptPerformance || []).map((d: any, i: number) => (
              <tr key={i}><td className="font-semibold">{lang === 'ar' ? d.name_ar : d.name_en}</td><td><Badge tone={d.kpi_score >= 80 ? 'ok' : 'warn'}>{d.kpi_score}</Badge></td><td>{d.occupancy_pct}%</td><td>{d.wait_minutes}m</td><td>{d.satisfaction_pct}%</td></tr>
            ))}
          </tbody></table></div>
        </Panel>
      </div>
      <Panel className="p-4">
        <h3 className="font-display mb-3 text-base font-bold">{t('analytics.lowStockTitle')}</h3>
        {(a?.lowStock || []).length === 0 ? <Empty text={t('common.noRecords')} /> : (
          <div className="table-wrap"><table className="data-table"><thead><tr><th>{t('common.item')}</th><th>{t('common.onHand')}</th><th>{t('common.reorder')}</th><th>{t('common.unit')}</th></tr></thead><tbody>
            {(a?.lowStock || []).map((i: any) => <tr key={i.id}><td className="font-semibold">{lang === 'ar' ? i.name_ar : i.name_en}</td><td>{i.quantity}</td><td>{i.reorder_level}</td><td>{i.unit}</td></tr>)}
          </tbody></table></div>
        )}
      </Panel>
    </>
  );
}
