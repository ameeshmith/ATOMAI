import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Code2,
  Download,
  LayoutDashboard,
  Lightbulb,
  Loader2,
  MessageSquare,
  Table2,
} from 'lucide-react';
import { datasetApi, reportsApi } from '../lib/api';
import type { DatasetProfile, DatasetSummary, InsightItem } from '../types';
import { AskAtomTab } from '../components/workspace/AskAtomTab';
import { DataExplorerTab } from '../components/workspace/DataExplorerTab';
import { InsightsTab } from '../components/workspace/InsightsTab';
import { OverviewTab } from '../components/workspace/OverviewTab';
import { SqlQueriesTab } from '../components/workspace/SqlQueriesTab';
import { VisualisationsTab } from '../components/workspace/VisualisationsTab';

export type WorkspaceTab =
  | 'overview'
  | 'explorer'
  | 'ask'
  | 'visualisations'
  | 'insights'
  | 'sql';

interface WorkspacePageProps {
  datasetId: string;
  initialTab?: WorkspaceTab;
  onBack: () => void;
  onReportGenerated?: () => void;
}

export const WorkspacePage: React.FC<WorkspacePageProps> = ({
  datasetId,
  initialTab = 'overview',
  onBack,
  onReportGenerated,
}) => {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(initialTab);
  const [dataset, setDataset] = useState<DatasetSummary | null>(null);
  const [profile, setProfile] = useState<DatasetProfile | null>(null);
  const [insights, setInsights] = useState<InsightItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    Promise.all([
      datasetApi.get(datasetId),
      datasetApi.profile(datasetId),
      datasetApi.insights(datasetId),
    ])
      .then(([ds, prof, ins]) => {
        setDataset(ds);
        setProfile(prof);
        setInsights(ins);
      })
      .catch((err: unknown) => {
        const msg =
          (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
          (err instanceof Error ? err.message : 'Failed to load dataset workspace.');
        setLoadError(msg);
      })
      .finally(() => setLoading(false));
  }, [datasetId]);

  const handleExportPdf = async () => {
    if (!dataset || exporting) return;
    setExporting(true);
    try {
      const report = await reportsApi.generate(dataset.id);
      onReportGenerated?.();
      window.open(reportsApi.getDownloadUrl(report.id), '_blank');
    } finally {
      setExporting(false);
    }
  };

  const tabs: { id: WorkspaceTab; label: string; icon: React.ElementType }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'explorer', label: 'Data Explorer', icon: Table2 },
    { id: 'ask', label: 'Ask AtomAI', icon: MessageSquare },
    { id: 'visualisations', label: 'Visualisations', icon: BarChart3 },
    { id: 'insights', label: 'Insights', icon: Lightbulb },
    { id: 'sql', label: 'SQL Queries', icon: Code2 },
  ];

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center font-mono text-xs text-zinc-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        loading workspace...
      </div>
    );
  }

  if (loadError || !dataset || !profile) {
    return (
      <div className="flex h-96 flex-col items-center justify-center gap-4 text-center">
        <p className="font-mono text-xs text-red-400">
          {loadError || 'Dataset not found on this serverless instance.'}
        </p>
        <button
          type="button"
          onClick={onBack}
          className="rounded-md border border-white/15 bg-zinc-900/60 px-4 py-2 font-mono text-xs text-zinc-200 hover:bg-white/10"
        >
          Back to Overview
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/[0.08] bg-zinc-900/60 text-zinc-400 transition hover:border-white/20 hover:text-white"
            title="Back to Overview"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-semibold tracking-tight text-white">{dataset.name}</h1>
              {dataset.is_sample && (
                <span className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                  sample
                </span>
              )}
            </div>
            <p className="font-mono text-[11px] text-zinc-500">
              {dataset.filename} · {dataset.row_count.toLocaleString()} rows · {dataset.column_count}{' '}
              columns
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportPdf}
          disabled={exporting}
          className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-zinc-900/60 px-3 py-1.5 font-mono text-xs text-zinc-200 transition hover:border-white/30 hover:text-white disabled:opacity-50"
        >
          {exporting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5" />
          )}
          {exporting ? 'generating...' : 'export_pdf'}
        </button>
      </div>

      {/* Underline Tab Bar */}
      <div className="flex flex-wrap gap-6 border-b border-white/[0.07]">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 text-xs font-medium transition ${
                active
                  ? 'border-white text-white'
                  : 'border-transparent text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <tab.icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      <div>
        {activeTab === 'overview' && <OverviewTab profile={profile} />}
        {activeTab === 'explorer' && <DataExplorerTab datasetId={dataset.id} profile={profile} />}
        {activeTab === 'ask' && <AskAtomTab datasetId={dataset.id} />}
        {activeTab === 'visualisations' && <VisualisationsTab datasetId={dataset.id} />}
        {activeTab === 'insights' && <InsightsTab insights={insights} />}
        {activeTab === 'sql' && <SqlQueriesTab datasetId={dataset.id} />}
      </div>
    </div>
  );
};
