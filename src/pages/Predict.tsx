import { useEffect, useMemo, useState } from 'react';
import { BrainCircuit } from 'lucide-react';
import { api, PUBLIC } from '../api';
import Chart from '../components/Chart';
import { PageHeader, Panel, Badge, StatusBadge, Empty, Select, StatCard, Banner } from '../components/ui';
import { useApp } from '../state';

export default function Predict() {
  const { data, t, lang } = useApp();
  const [forecast, setForecast] = useState<any>(null);
  const [hospitalId, setHospitalId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    api(`${PUBLIC}/forecast`).then((f) => { if (alive) { setForecast(f); if (f?.hospitals?.[0]) setHospitalId(f.hospitals[0].hospitalId); } }).catch(() => {}).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const hospitals = forecast?.hospitals || [];
  const selected = hospitals.find((h: any) => h.hospitalId === hospitalId) || hospitals[0];
  const bedHistory = selected?.series?.bed_occupancy_pct?.history || [];
  const bedForecast = selected?.series?.bed_occupancy_pct?.forecast || [];
  const opdForecast = selected?.series?.opd_visits?.forecast || [];

  const bedChart = useMemo(() => {
    const dates = [...bedHistory.map((x: any) => x.date.slice(5)), ...bedForecast.map((x: any) => x.date.slice(5))];
    const histVals = bedHistory.map((x: any) => x.value);
    const fcVals = new Array(histVals.length).fill(null).concat(bedForecast.map((x: any) => x.value));
    const upper = new Array(histVals.length).fill(null).concat(bedForecast.map((x: any) => x.upper));
    const lower = new Array(histVals.length).fill(null).concat(bedForecast.map((x: any) => x.lower));
    return {
      tooltip: { trigger: 'axis' },
      legend: { data: [t('predict.history'), t('predict.forecast')] },
      grid: { left: 30, right: 14, top: 30, bottom: 24, containLabel: true },
      xAxis: { type: 'category', data: dates },
      yAxis: { type: 'value', min: 30, max: 100, name: '%' },
      series: [
        { type: 'line', name: t('predict.history'), data: histVals.concat(new Array(bedForecast.length).fill(null)), lineStyle: { width: 3, color: '#1668e3' }, symbol: 'circle', symbolSize: 5 },
        { type: 'line', name: t('predict.forecast'), data: fcVals, lineStyle: { width: 3, color: '#0b9f93', type: 'dashed' }, symbol: 'diamond', symbolSize: 6 },
        { type: 'line', name: t('predict.upper'), data: upper, lineStyle: { opacity: 0 }, areaStyle: { color: 'rgba(11,159,147,0.12)' }, stack: undefined, showSymbol: false },
        { type: 'line', name: t('predict.lower'), data: lower, lineStyle: { opacity: 0 }, areaStyle: { color: 'rgba(238,244,250,1)' }, showSymbol: false },
      ],
    };
  }, [bedHistory, bedForecast, t]);

  if (!data) return <div className="panel p-6">{t('common.loading')}</div>;
  if (loading) return <div className="panel p-6">{t('common.loading')}</div>;

  return (
    <>
      <PageHeader titleKey="page.predict.title" subtitleKey="page.predict.subtitle" icon={BrainCircuit} />
      <Banner tone="info">{t('predict.restriction')}</Banner>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Select value={String(hospitalId ?? '')} onChange={(v) => setHospitalId(Number(v))} options={hospitals.map((h: any) => ({ value: String(h.hospitalId), label: lang === 'ar' ? h.name_ar : h.name_en }))} />
        <Badge tone="info">{t('predict.horizon')}: 7 {t('predict.days')}</Badge>
        <Badge tone={selected?.series?.bed_occupancy_pct?.confidence === 'high' ? 'ok' : selected?.series?.bed_occupancy_pct?.confidence === 'medium' ? 'warn' : 'danger'}>{t('predict.confidence')}: {selected?.series?.bed_occupancy_pct?.confidence}</Badge>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard index={0} label={t('predict.currentOccupancy')} value={`${selected?.currentOccupancyPct ?? 0}%`} hint={t('predict.currentOccupancyHint')} tone="brand" />
        <StatCard index={1} label={t('predict.peakForecast')} value={`${selected?.peakForecastOccupancyPct ?? 0}%`} hint={t('predict.peakHint')} tone="warn" />
        <StatCard index={2} label={t('predict.daysTo85')} value={selected?.daysTo85Pct ?? t('common.na')} hint={t('predict.daysHint')} tone="danger" />
        <StatCard index={3} label={t('predict.equipmentPeak')} value={`${selected?.equipmentPeakUtilizationPct ?? 0}%`} hint={t('predict.equipmentHint')} tone="teal" />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Panel className="p-4 md:p-5">
          <h3 className="font-display mb-3 text-base font-bold">{t('predict.bedTitle')}</h3>
          <Chart option={bedChart} height={280} />
        </Panel>
        <Panel className="p-4 md:p-5">
          <h3 className="font-display mb-3 text-base font-bold">{t('predict.staffingTitle')}</h3>
          <div className="table-wrap"><table className="data-table"><thead><tr><th>{t('common.date')}</th><th>{t('predict.opd')}</th><th>{t('predict.admissions')}</th><th>{t('predict.dayShifts')}</th><th>{t('predict.eveningShifts')}</th><th>{t('predict.nightShifts')}</th><th>{t('predict.total')}</th></tr></thead><tbody>
            {(selected?.staffing || []).map((s: any) => (
              <tr key={s.date}><td>{s.date}</td><td>{s.opdVisits}</td><td>{s.admissions}</td><td>{s.dayShifts}</td><td>{s.eveningShifts}</td><td>{s.nightShifts}</td><td className="font-semibold">{s.totalShifts}</td></tr>
            ))}
          </tbody></table></div>
        </Panel>
      </div>
      <Panel className="mt-4 p-4">
        <h3 className="font-display mb-2 text-base font-bold">{t('predict.methodTitle')}</h3>
        <p className="muted text-sm leading-relaxed">{forecast?.method}</p>
        <p className="muted mt-2 text-xs">{t('predict.methodNote')}</p>
      </Panel>
    </>
  );
}
