import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight, Download, Loader2, Plus, Trash2 } from 'lucide-react';
import { analyticsApi, datasetApi, reportsApi, settingsApi } from '../lib/api';
import { Sidebar, type AppSection } from '../components/layout/Sidebar';
import { WorkspacePage, type WorkspaceTab } from './WorkspacePage';
import type {
  AnalysisHistoryItem,
  DatasetSummary,
  ReportMetadata,
  SettingsStatus,
} from '../types';

interface DashboardPageProps {
  onBackToLanding: () => void;
}

const glass =
  'rounded-xl border border-white/[0.10] bg-zinc-800/35 backdrop-blur-xl shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]';
const row = 'flex items-center justify-between px-4 py-3 transition hover:bg-white/[0.04]';

const fade = {
  hidden: { opacity: 0, y: 10 },
  visible: (i: number) => ({ opacity: 1, y: 0, transition: { delay: i * 0.06, duration: 0.35 } }),
};

const timeAgo = (iso: string) => {
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
};

export const DashboardPage: React.FC<DashboardPageProps> = ({ onBackToLanding }) => {
  const [section, setSection] = useState<AppSection>('overview');
  const [selectedDatasetId, setSelectedDatasetId] = useState<string | null>(null);
  const [initialWorkspaceTab, setInitialWorkspaceTab] = useState<WorkspaceTab>('overview');

  const [datasets, setDatasets] = useState<DatasetSummary[]>([]);
  const [history, setHistory] = useState<AnalysisHistoryItem[]>([]);
  const [reports, setReports] = useState<ReportMetadata[]>([]);
  const [settings, setSettings] = useState<SettingsStatus | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const refreshAll = useCallback(async () => {
    const [dsList, histList, repList, setStatus] = await Promise.all([
      datasetApi.list(),
      analyticsApi.history(),
      reportsApi.list(),
      settingsApi.status(),
    ]);
    setDatasets(dsList);
    setHistory(histList);
    setReports(repList);
    setSettings(setStatus);
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const handleFileUpload = async (file: File) => {
    setUploadError(null);
    setUploading(true);
    try {
      const created = await datasetApi.upload(file);
      await refreshAll();
      setInitialWorkspaceTab('overview');
      setSelectedDatasetId(created.id);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        (err instanceof Error ? err.message : 'Upload failed.');
      setUploadError(msg);
    } finally {
      setUploading(false);
    }
  };

  const openDataset = (id: string, tab: WorkspaceTab = 'overview') => {
    setInitialWorkspaceTab(tab);
    setSelectedDatasetId(id);
  };

  const handleDeleteDataset = async (id: string) => {
    await datasetApi.remove(id);
    if (selectedDatasetId === id) setSelectedDatasetId(null);
    await refreshAll();
  };

  const DatasetRow: React.FC<{ ds: DatasetSummary; deletable?: boolean }> = ({ ds, deletable }) => (
    <div className={`${row} group cursor-pointer`} onClick={() => openDataset(ds.id)}>
      <div className="flex min-w-0 items-center gap-3">
        <span className="truncate text-sm text-zinc-100">{ds.name}</span>
        <span className="shrink-0 font-mono text-[11px] text-zinc-500">
          {ds.row_count.toLocaleString()} × {ds.column_count}
        </span>
      </div>
      <div className="flex items-center gap-2">
        {deletable && !ds.is_sample && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleDeleteDataset(ds.id);
            }}
            className="rounded p-1 text-zinc-600 opacity-0 transition group-hover:opacity-100 hover:text-red-400"
            title="Delete"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
        <ArrowUpRight className="h-3.5 w-3.5 text-zinc-600 transition group-hover:text-[#D4FF3F]" />
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen text-zinc-100">
      <Sidebar
        activeSection={selectedDatasetId ? 'datasets' : section}
        onSelectSection={(sec) => {
          setSelectedDatasetId(null);
          setSection(sec);
        }}
        onNewAnalysis={() => {
          setSelectedDatasetId(null);
          setSection('overview');
        }}
        onBackToLanding={onBackToLanding}
        settings={settings}
      />

      <main className="h-screen flex-1 overflow-y-auto px-6 py-8 lg:px-12">
        {selectedDatasetId ? (
          <WorkspacePage
            datasetId={selectedDatasetId}
            initialTab={initialWorkspaceTab}
            onBack={() => {
              setSelectedDatasetId(null);
              refreshAll();
            }}
            onReportGenerated={refreshAll}
          />
        ) : (
          <div className="mx-auto max-w-3xl">
            {section === 'overview' && (
              <motion.div initial="hidden" animate="visible" className="space-y-10">
                {/* Drop zone */}
                <motion.label
                  custom={0}
                  variants={fade}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    const f = e.dataTransfer.files?.[0];
                    if (f) handleFileUpload(f);
                  }}
                  className={`group mt-10 flex h-56 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed backdrop-blur-xl transition ${
                    isDragging
                      ? 'border-[#D4FF3F]/60 bg-[#D4FF3F]/[0.05]'
                      : 'border-white/15 bg-white/[0.02] hover:border-white/30'
                  }`}
                >
                  <input
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleFileUpload(f);
                    }}
                  />
                  {uploading ? (
                    <Loader2 className="h-6 w-6 animate-spin text-[#D4FF3F]" />
                  ) : (
                    <>
                      <span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-zinc-300 transition group-hover:border-[#D4FF3F]/60 group-hover:text-[#D4FF3F]">
                        <Plus className="h-5 w-5" />
                      </span>
                      <span className="mt-4 text-sm text-zinc-200">Drop a CSV or Excel file</span>
                    </>
                  )}
                </motion.label>

                {uploadError && <p className="-mt-6 text-center text-xs text-red-400">{uploadError}</p>}

                {datasets.length > 0 && (
                  <motion.div custom={1} variants={fade}>
                    <h2 className="mb-3 text-sm text-zinc-400">Datasets</h2>
                    <div className={`${glass} divide-y divide-white/[0.06] overflow-hidden`}>
                      {datasets.slice(0, 5).map((ds) => (
                        <DatasetRow key={ds.id} ds={ds} />
                      ))}
                    </div>
                  </motion.div>
                )}

                {history.length > 0 && (
                  <motion.div custom={2} variants={fade}>
                    <h2 className="mb-3 text-sm text-zinc-400">Recent</h2>
                    <div className={`${glass} divide-y divide-white/[0.06] overflow-hidden`}>
                      {history.slice(0, 5).map((h) => (
                        <div
                          key={h.id}
                          onClick={() => openDataset(h.dataset_id, 'ask')}
                          className={`${row} group cursor-pointer`}
                        >
                          <span className="truncate text-sm text-zinc-200">{h.question}</span>
                          <span className="shrink-0 pl-4 font-mono text-[11px] text-zinc-600">
                            {timeAgo(h.created_at)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </motion.div>
            )}

            {section === 'datasets' && (
              <div className="space-y-4">
                <h1 className="text-lg font-medium text-white">Datasets</h1>
                <div className={`${glass} divide-y divide-white/[0.06] overflow-hidden`}>
                  {datasets.map((ds) => (
                    <DatasetRow key={ds.id} ds={ds} deletable />
                  ))}
                </div>
              </div>
            )}

            {section === 'analyses' && (
              <div className="space-y-4">
                <h1 className="text-lg font-medium text-white">Recent</h1>
                {history.length === 0 ? (
                  <p className="text-sm text-zinc-500">Nothing yet.</p>
                ) : (
                  <div className={`${glass} divide-y divide-white/[0.06] overflow-hidden`}>
                    {history.map((h) => (
                      <div
                        key={h.id}
                        onClick={() => openDataset(h.dataset_id, 'ask')}
                        className={`${row} cursor-pointer`}
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm text-zinc-200">{h.question}</div>
                          <div className="font-mono text-[11px] text-zinc-600">{h.dataset_name}</div>
                        </div>
                        <span className="shrink-0 pl-4 font-mono text-[11px] text-zinc-600">
                          {timeAgo(h.created_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {section === 'reports' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h1 className="text-lg font-medium text-white">Reports</h1>
                  {datasets[0] && (
                    <button
                      type="button"
                      onClick={async () => {
                        await reportsApi.generate(datasets[0].id);
                        await refreshAll();
                      }}
                      className="rounded-md bg-[#D4FF3F] px-3 py-1.5 text-xs font-medium text-black hover:bg-[#c4ef2f]"
                    >
                      New report
                    </button>
                  )}
                </div>
                {reports.length === 0 ? (
                  <p className="text-sm text-zinc-500">Nothing yet.</p>
                ) : (
                  <div className={`${glass} divide-y divide-white/[0.06] overflow-hidden`}>
                    {reports.map((rep) => (
                      <a
                        key={rep.id}
                        href={reportsApi.getDownloadUrl(rep.id)}
                        target="_blank"
                        rel="noreferrer"
                        className={`${row} group`}
                      >
                        <span className="truncate text-sm text-zinc-200">{rep.dataset_name}</span>
                        <span className="flex items-center gap-3 font-mono text-[11px] text-zinc-600">
                          {timeAgo(rep.created_at)}
                          <Download className="h-3.5 w-3.5 transition group-hover:text-[#D4FF3F]" />
                        </span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}

            {section === 'settings' && (
              <div className="space-y-4">
                <h1 className="text-lg font-medium text-white">Settings</h1>
                <div className={`${glass} divide-y divide-white/[0.06] overflow-hidden text-sm`}>
                  {[
                    ['Model', settings?.model_name ?? '—'],
                    ['Provider', settings?.is_demo_mode ? 'Demo' : settings?.active_provider ?? '—'],
                    ['Groq key', settings?.groq_configured ? 'Set' : 'Not set'],
                    ['OpenAI key', settings?.openai_configured ? 'Set' : 'Not set'],
                    ['Anthropic key', settings?.anthropic_configured ? 'Set' : 'Not set'],
                  ].map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between px-4 py-3">
                      <span className="text-zinc-400">{k}</span>
                      <span className="font-mono text-xs text-zinc-200">{v}</span>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-zinc-600">Keys are read from .env on the server.</p>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
