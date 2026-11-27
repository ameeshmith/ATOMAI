import React, { useEffect, useState } from 'react';
import { BarChart3, Loader2, Plus } from 'lucide-react';
import { analyticsApi } from '../../lib/api';
import type { ChartSpec, ChartType } from '../../types';
import { ChartRenderer } from '../charts/ChartRenderer';

interface VisualisationsTabProps {
  datasetId: string;
}

export const VisualisationsTab: React.FC<VisualisationsTabProps> = ({ datasetId }) => {
  const [charts, setCharts] = useState<{ title: string; spec: ChartSpec; summary?: string }[]>([]);
  const [prompt, setPrompt] = useState('');
  const [chartType, setChartType] = useState<ChartType | ''>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    analyticsApi.history(datasetId).then((items) => {
      const withCharts = items
        .filter((i) => i.chart)
        .map((i) => ({ title: i.question, spec: i.chart!, summary: i.summary }));
      setCharts(withCharts);
    });
  }, [datasetId]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await analyticsApi.visualize(
        datasetId,
        prompt.trim(),
        chartType ? (chartType as ChartType) : undefined
      );
      setCharts((prev) => [{ title: prompt.trim(), spec: res.chart, summary: res.summary }, ...prev]);
      setPrompt('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to generate visualization.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleGenerate}
        className="flex flex-wrap items-center gap-3 rounded-xl border border-[#e5e5e5] bg-[#fafafa] p-3.5 dark:border-white/[0.08] dark:bg-white/[0.03] backdrop-blur-xl"
      >
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Describe a chart (e.g., 'Revenue by region' or 'Monthly sales trend')..."
          className="min-w-[240px] flex-1 rounded-md border border-[#e5e5e5] bg-white px-3 py-2 text-xs outline-none focus:border-black dark:border-white/[0.08] dark:bg-black/30 dark:focus:border-[#D4FF3F]/50"
        />
        <select
          value={chartType}
          onChange={(e) => setChartType(e.target.value as ChartType | '')}
          className="rounded-md border border-[#e5e5e5] bg-white px-3 py-2 font-mono text-xs outline-none dark:border-white/[0.08] dark:bg-black/30"
        >
          <option value="">auto</option>
          <option value="bar">bar</option>
          <option value="line">line</option>
          <option value="area">area</option>
          <option value="pie">pie</option>
          <option value="scatter">scatter</option>
        </select>
        <button
          type="submit"
          disabled={loading || !prompt.trim()}
          className="inline-flex items-center gap-1.5 rounded-md bg-black px-4 py-2 font-mono text-xs font-medium text-white transition hover:bg-[#222] disabled:opacity-40 dark:bg-[#D4FF3F] dark:text-black dark:hover:bg-[#c4ef2f]"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
          create
        </button>
      </form>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 font-mono text-xs text-red-500">
          {error}
        </div>
      )}

      {charts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#e5e5e5] py-16 text-center dark:border-white/[0.08]">
          <BarChart3 className="mx-auto h-7 w-7 text-[#aaa] dark:text-[#444]" />
          <h4 className="mt-3 text-sm font-medium">No charts generated yet</h4>
          <p className="mt-1 font-mono text-xs text-[#888] dark:text-[#555]">
            Describe a chart above or ask a question in Ask Atom AI.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {charts.map((item, idx) => (
            <div key={idx} className="space-y-2">
              <ChartRenderer spec={item.spec} height={280} />
              {item.summary && (
                <p className="px-1 text-xs text-[#666] dark:text-[#666]">{item.summary}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
