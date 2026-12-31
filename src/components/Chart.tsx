import { useEffect, useMemo, useRef } from 'react';
import * as echarts from 'echarts';
import { useApp } from '../state';

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

export default function Chart({ option, height = 260, className = '' }: { option: any; height?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const { theme, lang, dir } = useApp();

  const finalOption = useMemo(() => {
    const o = clone(option || {});
    const dark = theme === 'dark';
    const textColor = dark ? '#a9c1db' : '#51677d';
    const gridColor = dark ? 'rgba(160,200,240,0.13)' : 'rgba(11,34,57,0.08)';
    const fontFamily = lang === 'ar' ? 'Noto Sans Arabic, IBM Plex Sans, sans-serif' : 'IBM Plex Sans, sans-serif';
    o.backgroundColor = 'transparent';
    o.textStyle = { ...(o.textStyle || {}), fontFamily, color: textColor };
    o.animationDuration = 500;
    if (o.tooltip) {
      o.tooltip = { ...o.tooltip, backgroundColor: dark ? '#0e2740' : '#0b2239', borderWidth: 0, textStyle: { color: '#eef6ff', fontFamily, fontSize: 12 } };
    }
    if (o.legend) o.legend = { ...o.legend, textStyle: { color: textColor, fontFamily, fontSize: 11 } };
    const axis = (a: any) => ({
      ...a,
      axisLabel: { ...(a.axisLabel || {}), color: textColor, fontFamily, fontSize: 10 },
      nameTextStyle: { ...(a.nameTextStyle || {}), color: textColor, fontFamily },
      axisLine: { ...(a.axisLine || {}), lineStyle: { color: gridColor } },
      splitLine: a.type === 'value' ? { lineStyle: { color: gridColor, type: 'dashed' } } : (a.splitLine || { show: false }),
    });
    if (o.xAxis) o.xAxis = Array.isArray(o.xAxis) ? o.xAxis.map((a: any) => axis({ ...a, inverse: dir === 'rtl' ? true : a.inverse })) : axis({ ...o.xAxis, inverse: dir === 'rtl' ? true : o.xAxis.inverse });
    if (o.yAxis) o.yAxis = Array.isArray(o.yAxis) ? o.yAxis.map((a: any) => axis({ ...a, position: dir === 'rtl' ? 'right' : a.position })) : axis({ ...o.yAxis, position: dir === 'rtl' ? 'right' : o.yAxis.position });
    if (o.grid) o.grid = { ...o.grid, ...(dir === 'rtl' && o.grid.right === undefined ? { left: 10 } : {}) };
    if (Array.isArray(o.series)) {
      o.series = o.series.map((s: any) => {
        if (s.type === 'pie') return { ...s, clockwise: dir !== 'rtl', label: { ...(s.label || {}), fontFamily, color: textColor } };
        return { ...s, label: s.label ? { ...s.label, fontFamily, color: textColor } : s.label };
      });
    }
    return o;
  }, [option, theme, lang, dir]);

  useEffect(() => {
    if (!ref.current) return;
    const chart = echarts.init(ref.current, undefined, { renderer: 'canvas' });
    chart.setOption(finalOption, true);
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(ref.current);
    return () => { ro.disconnect(); chart.dispose(); };
  }, [finalOption]);

  return <div ref={ref} className={className} style={{ width: '100%', height }} role="img" aria-label="Data chart" />;
}
