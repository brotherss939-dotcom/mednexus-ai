import type { AppDb } from './db.ts';

export interface ForecastResult {
  forecast: number[];
  slope: number;
  intercept: number;
  r2: number;
  rmse: number;
  confidence: 'high' | 'medium' | 'low';
  lower: number[];
  upper: number[];
}

/** Ordinary least squares with a simple prediction interval. Deterministic and explainable. */
export function linearForecast(values: number[], horizon = 7): ForecastResult {
  const n = values.length;
  if (n < 3) throw new Error('At least 3 observations are required');
  const meanX = (n - 1) / 2;
  const meanY = values.reduce((a, b) => a + b, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (i - meanX) ** 2;
    sxy += (i - meanX) * (values[i] - meanY);
    syy += (values[i] - meanY) ** 2;
  }
  const slope = sxx === 0 ? 0 : sxy / sxx;
  const intercept = meanY - slope * meanX;
  let sse = 0;
  for (let i = 0; i < n; i++) {
    const pred = intercept + slope * i;
    sse += (values[i] - pred) ** 2;
  }
  const rmse = Math.sqrt(sse / n);
  const r2 = syy === 0 ? 1 : Math.max(0, 1 - sse / syy);
  const relativeError = meanY === 0 ? 0 : rmse / Math.abs(meanY);
  const confidence: ForecastResult['confidence'] = r2 >= 0.65 && relativeError <= 0.08 ? 'high' : r2 >= 0.3 && relativeError <= 0.2 ? 'medium' : 'low';
  const forecast: number[] = [];
  const lower: number[] = [];
  const upper: number[] = [];
  const width = 1.96 * rmse * Math.sqrt(1 + 1 / n);
  for (let h = 1; h <= horizon; h++) {
    const pred = intercept + slope * (n - 1 + h);
    forecast.push(pred);
    lower.push(pred - width);
    upper.push(pred + width);
  }
  return { forecast, slope, intercept, r2, rmse, confidence, lower, upper };
}

const round = (n: number, digits = 1) => Math.round(n * 10 ** digits) / 10 ** digits;

export function buildForecasts(db: AppDb, orgId: number, horizon = 7) {
  const today = new Date().toISOString().slice(0, 10);
  const nextDate = (offset: number) => {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + offset);
    return d.toISOString().slice(0, 10);
  };
  const hospitals = db.all<{ id: number; name_en: string; name_ar: string; beds_total: number; beds_occupied: number }>(
    'SELECT id, name_en, name_ar, beds_total, beds_occupied FROM hospitals WHERE org_id = ? ORDER BY id', orgId,
  );
  const keys = ['bed_occupancy_pct', 'opd_visits', 'inpatient_admissions', 'equipment_utilization_pct'] as const;
  const hospitalsOut = hospitals.map((h) => {
    const series: Record<string, { history: Array<{ date: string; value: number }>; forecast: Array<{ date: string; value: number; lower: number; upper: number }>; confidence: string; r2: number; slopePerDay: number }> = {};
    for (const key of keys) {
      const rows = db.all<{ metric_date: string; value: number }>(
        `SELECT metric_date, value FROM operational_metrics WHERE org_id = ? AND hospital_id = ? AND metric_key = ? ORDER BY metric_date DESC LIMIT 30`,
        orgId, h.id, key,
      ).reverse();
      const vals = rows.map((r) => r.value);
      const res = linearForecast(vals, horizon);
      const cap = key === 'bed_occupancy_pct' || key === 'equipment_utilization_pct' ? 100 : null;
      const clamp = (v: number) => (cap === null ? Math.max(0, v) : Math.min(cap, Math.max(0, v)));
      series[key] = {
        history: rows.slice(-14).map((r) => ({ date: r.metric_date, value: r.value })),
        forecast: res.forecast.map((v, i) => ({ date: nextDate(i + 1), value: round(clamp(v)), lower: round(clamp(res.lower[i])), upper: round(clamp(res.upper[i])) })),
        confidence: res.confidence,
        r2: round(res.r2, 2),
        slopePerDay: round(res.slope, 2),
      };
    }

    const opdFc = series.opd_visits.forecast;
    const admFc = series.inpatient_admissions.forecast;
    const bedFc = series.bed_occupancy_pct.forecast;
    const eqFc = series.equipment_utilization_pct.forecast;

    // Transparent planning heuristics for staff scheduling, not a clinical model.
    const staffing = opdFc.map((day, i) => {
      const opd = day.value;
      const admissions = admFc[i].value;
      const dayShifts = Math.max(1, Math.ceil(opd / 45));
      const eveningShifts = Math.max(1, Math.ceil(opd * 0.45 / 45));
      const nightShifts = Math.max(1, Math.ceil((admissions * 0.35 + 4) / 8));
      return { date: day.date, opdVisits: opd, admissions, dayShifts, eveningShifts, nightShifts, totalShifts: dayShifts + eveningShifts + nightShifts };
    });

    const peakBed = Math.max(...bedFc.map((d) => d.value));
    let daysTo85: number | null = null;
    for (let i = 0; i < bedFc.length; i++) {
      if (bedFc[i].value >= 85) { daysTo85 = i + 1; break; }
    }
    return {
      hospitalId: h.id,
      name_en: h.name_en,
      name_ar: h.name_ar,
      bedsTotal: h.beds_total,
      bedsOccupied: h.beds_occupied,
      currentOccupancyPct: h.beds_total > 0 ? round((h.beds_occupied / h.beds_total) * 100) : 0,
      peakForecastOccupancyPct: peakBed,
      daysTo85Pct: daysTo85,
      series,
      staffing,
      equipmentPeakUtilizationPct: Math.max(...eqFc.map((d) => d.value)),
      dates: opdFc.map((d) => d.date),
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    source: 'Synthetic operational metrics — 30 most recent daily values per series',
    method: 'Ordinary least squares trend with a 95% prediction interval. Staffing uses fixed planning ratios (45 OPD visits per day shift; admission-based night shifts). These are operational planning heuristics, not clinical predictions.',
    horizonDays: horizon,
    hospitals: hospitalsOut,
  };
}
