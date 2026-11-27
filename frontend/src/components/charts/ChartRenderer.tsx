import React, { useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Table2, X } from 'lucide-react';
import type { ChartSpec, ChartType } from '../../types';
import { downloadCsv, formatNumber } from '../../lib/utils';

const COLORS = ['#D4FF3F', '#A1A1AA', '#3b82f6', '#eab308', '#ef4444', '#a855f7'];

interface ChartRendererProps {
  spec: ChartSpec;
  height?: number;
  allowTypeSwitch?: boolean;
}

export const ChartRenderer: React.FC<ChartRendererProps> = ({
  spec,
  height = 300,
  allowTypeSwitch = true,
}) => {
  const [activeType, setActiveType] = useState<ChartType>(spec.chart_type);
  const [showData, setShowData] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const columns = useMemo(() => {
    if (!spec.data.length) return [];
    return Object.keys(spec.data[0]);
  }, [spec.data]);

  const handleDownloadSvg = () => {
    const svg = containerRef.current?.querySelector('svg');
    if (!svg) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svg);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${spec.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tooltipStyle = {
    backgroundColor: 'rgba(15,15,16,0.92)',
    border: '1px solid #262626',
    borderRadius: '6px',
    fontSize: '12px',
    color: '#ffffff',
  };

  const renderHeatmap = () => {
    const xLabels = Array.from(new Set(spec.data.map((d) => String(d.x))));
    const yLabels = Array.from(new Set(spec.data.map((d) => String(d.y))));
    const lookup = new Map<string, number>();
    spec.data.forEach((d) => lookup.set(`${d.x}__${d.y}`, Number(d.value ?? 0)));

    return (
      <div className="overflow-x-auto py-2">
        <div
          className="inline-grid gap-1 text-xs"
          style={{ gridTemplateColumns: `120px repeat(${xLabels.length}, minmax(72px, 1fr))` }}
        >
          <div />
          {xLabels.map((xl) => (
            <div key={xl} className="truncate px-1 text-center font-mono text-[#888]" title={xl}>
              {xl}
            </div>
          ))}
          {yLabels.map((yl) => (
            <React.Fragment key={yl}>
              <div className="flex items-center truncate pr-2 font-mono text-[#888]" title={yl}>
                {yl}
              </div>
              {xLabels.map((xl) => {
                const val = lookup.get(`${xl}__${yl}`) ?? 0;
                const intensity = Math.min(1, Math.abs(val));
                const bg =
                  val >= 0
                    ? `rgba(212, 255, 63, ${0.12 + intensity * 0.65})`
                    : `rgba(239, 68, 68, ${0.12 + intensity * 0.65})`;
                return (
                  <div
                    key={`${xl}-${yl}`}
                    className="flex h-10 items-center justify-center rounded border border-[#e5e5e5] font-mono text-[11px] tabular-nums dark:border-white/[0.08]"
                    style={{ backgroundColor: bg }}
                    title={`${xl} × ${yl}: ${val.toFixed(3)}`}
                  >
                    {val.toFixed(2)}
                  </div>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>
    );
  };

  const renderChart = () => {
    if (activeType === 'heatmap') return renderHeatmap();

    if (activeType === 'pie') {
      const valueKey = spec.y_keys[0]?.key || 'value';
      return (
        <ResponsiveContainer width="100%" height={height}>
          <PieChart>
            <Pie
              data={spec.data}
              dataKey={valueKey}
              nameKey={spec.x_key}
              cx="50%"
              cy="50%"
              innerRadius={56}
              outerRadius={100}
              paddingAngle={2}
            >
              {spec.data.map((_, idx) => (
                <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: '12px' }} />
          </PieChart>
        </ResponsiveContainer>
      );
    }

    if (activeType === 'scatter') {
      const yKey = spec.y_keys[0]?.key || 'y';
      return (
        <ResponsiveContainer width="100%" height={height}>
          <ScatterChart margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#262626" strokeOpacity={0.25} />
            <XAxis dataKey={spec.x_key} name={spec.x_key} tick={{ fontSize: 11, fill: '#737373' }} />
            <YAxis dataKey={yKey} name={yKey} tick={{ fontSize: 11, fill: '#737373' }} />
            <Tooltip cursor={{ strokeDasharray: '3 3' }} contentStyle={tooltipStyle} />
            <Scatter name={spec.title} data={spec.data} fill="#D4FF3F" />
          </ScatterChart>
        </ResponsiveContainer>
      );
    }

    if (activeType === 'line') {
      return (
        <ResponsiveContainer width="100%" height={height}>
          <LineChart data={spec.data} margin={{ top: 10, right: 16, left: 4, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#262626" strokeOpacity={0.25} vertical={false} />
            <XAxis dataKey={spec.x_key} tick={{ fontSize: 11, fill: '#737373' }} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: '#737373' }} tickLine={false} axisLine={false} />
            <Tooltip contentStyle={tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: '12px' }} />
            {spec.y_keys.map((s, idx) => (
              <Line
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.label}
                stroke={COLORS[idx % COLORS.length]}
                strokeWidth={2}
                dot={{ r: 2.5 }}
                activeDot={{ r: 5 }}
                connectNulls
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      );
    }

    if (activeType === 'area') {
      return (
        <ResponsiveContainer width="100%" height={height}>
          <AreaChart data={spec.data} margin={{ top: 10, right: 16, left: 4, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#262626" strokeOpacity={0.25} vertical={false} />
            <XAxis dataKey={spec.x_key} tick={{ fontSize: 11, fill: '#737373' }} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: '#737373' }} tickLine={false} axisLine={false} />
            <Tooltip contentStyle={tooltipStyle} />
            {spec.y_keys.map((s, idx) => (
              <Area
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.label}
                stroke={COLORS[idx % COLORS.length]}
                fill={COLORS[idx % COLORS.length]}
                fillOpacity={0.14}
                strokeWidth={2}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      );
    }

    return (
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={spec.data} margin={{ top: 10, right: 16, left: 4, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#262626" strokeOpacity={0.25} vertical={false} />
          <XAxis dataKey={spec.x_key} tick={{ fontSize: 11, fill: '#737373' }} tickLine={false} />
          <YAxis tick={{ fontSize: 11, fill: '#737373' }} tickLine={false} axisLine={false} />
          <Tooltip contentStyle={tooltipStyle} />
          <Legend wrapperStyle={{ fontSize: '12px' }} />
          {spec.y_keys.map((s, idx) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.label}
              fill={COLORS[idx % COLORS.length]}
              radius={[3, 3, 0, 0]}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    );
  };

  return (
    <div className="rounded-xl border border-[#e5e5e5] bg-[#fafafa] p-4 dark:border-white/[0.08] dark:bg-white/[0.02]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-medium">{spec.title}</h4>
          {spec.subtitle && <p className="font-mono text-[11px] text-[#888]">{spec.subtitle}</p>}
        </div>
        <div className="flex items-center gap-1.5">
          {allowTypeSwitch && activeType !== 'heatmap' && (
            <div className="flex rounded-md border border-[#e5e5e5] bg-white p-0.5 font-mono text-[11px] dark:border-white/[0.08] dark:bg-black/30">
              {(['bar', 'line', 'area', 'pie'] as ChartType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setActiveType(t)}
                  className={`rounded px-2 py-0.5 transition-colors ${
                    activeType === t
                      ? 'bg-[#f0f0f0] font-medium text-black dark:bg-white/10 dark:text-white'
                      : 'text-[#888] hover:text-black dark:text-[#555] dark:hover:text-[#ccc]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => setShowData((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md border border-[#e5e5e5] px-2.5 py-1 font-mono text-[11px] text-[#666] transition hover:border-[#ccc] hover:text-black dark:border-white/[0.08] dark:text-[#777] dark:hover:border-[#333] dark:hover:text-white"
          >
            {showData ? <X className="h-3 w-3" /> : <Table2 className="h-3 w-3" />}
            {showData ? 'chart' : 'data'}
          </button>
          <button
            type="button"
            onClick={() =>
              activeType !== 'heatmap'
                ? handleDownloadSvg()
                : downloadCsv(`${spec.title}.csv`, columns, spec.data)
            }
            className="inline-flex items-center gap-1 rounded-md border border-[#e5e5e5] px-2 py-1 font-mono text-[11px] text-[#666] transition hover:border-[#ccc] hover:text-black dark:border-white/[0.08] dark:text-[#777] dark:hover:border-[#333] dark:hover:text-white"
            title="Download"
          >
            <Download className="h-3 w-3" />
          </button>
        </div>
      </div>

      {showData ? (
        <div className="max-h-72 overflow-auto rounded-lg border border-[#e5e5e5] dark:border-white/[0.08]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#e5e5e5] bg-[#f5f5f5] text-[#888] dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-[#555]">
              <tr>
                {columns.map((c) => (
                  <th key={c} className="px-3 py-2 font-mono font-medium">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ebebeb] dark:divide-white/[0.05]">
              {spec.data.map((row, idx) => (
                <tr key={idx}>
                  {columns.map((c) => (
                    <td key={c} className="px-3 py-1.5 font-mono tabular-nums text-[#555] dark:text-[#aaa]">
                      {formatNumber(row[c])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={containerRef}>{renderChart()}</div>
      )}
    </div>
  );
};
