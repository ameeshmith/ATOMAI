import React, { useEffect, useState } from 'react';
import { Check, Code2, Copy, Play } from 'lucide-react';
import { analyticsApi } from '../../lib/api';
import { formatNumber } from '../../lib/utils';
import type { AnalysisHistoryItem } from '../../types';

interface SqlQueriesTabProps {
  datasetId: string;
}

export const SqlQueriesTab: React.FC<SqlQueriesTabProps> = ({ datasetId }) => {
  const [history, setHistory] = useState<AnalysisHistoryItem[]>([]);
  const [sqlInput, setSqlInput] = useState('SELECT * FROM dataset LIMIT 10;');
  const [queryResult, setQueryResult] = useState<{
    columns: string[];
    rows: Record<string, unknown>[];
    execution_ms: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    analyticsApi.history(datasetId).then((items) => {
      setHistory(items.filter((i) => i.sql_query));
    });
  }, [datasetId]);

  const handleRunSql = async () => {
    if (!sqlInput.trim() || running) return;
    setRunning(true);
    setError(null);
    try {
      const res = await analyticsApi.querySql(datasetId, sqlInput);
      setQueryResult({
        columns: res.columns,
        rows: res.rows,
        execution_ms: res.execution_ms,
      });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        (err instanceof Error ? err.message : 'SQL query failed');
      setError(msg);
      setQueryResult(null);
    } finally {
      setRunning(false);
    }
  };

  const copyText = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-xl border border-[#e5e5e5] bg-[#fafafa] dark:border-white/[0.08] dark:bg-white/[0.02]">
        <div className="flex items-center justify-between border-b border-[#e5e5e5] bg-[#f2f2f2] px-4 py-2.5 dark:border-white/[0.08] dark:bg-white/[0.04]">
          <div className="flex items-center gap-2 font-mono text-xs text-[#666] dark:text-[#888]">
            <Code2 className="h-3.5 w-3.5" />
            duckdb_console
            <span className="text-[#aaa] dark:text-[#444]">(table: dataset)</span>
          </div>
          <button
            type="button"
            onClick={handleRunSql}
            disabled={running}
            className="inline-flex items-center gap-1.5 rounded-md bg-black px-3 py-1 font-mono text-xs font-medium text-white transition hover:bg-[#222] disabled:opacity-40 dark:bg-[#D4FF3F] dark:text-black dark:hover:bg-[#c4ef2f]"
          >
            <Play className="h-3 w-3" />
            {running ? 'running...' : 'run'}
          </button>
        </div>

        <textarea
          value={sqlInput}
          onChange={(e) => setSqlInput(e.target.value)}
          rows={4}
          className="w-full bg-white p-4 font-mono text-xs text-[#111] outline-none dark:bg-black/30 dark:text-[#d4d4d4]"
        />

        {error && (
          <div className="border-t border-red-500/30 bg-red-500/10 px-4 py-2 font-mono text-xs text-red-500">
            {error}
          </div>
        )}

        {queryResult && (
          <div className="border-t border-[#e5e5e5] dark:border-white/[0.08]">
            <div className="bg-[#f5f5f5] px-4 py-1.5 font-mono text-[11px] text-[#888] dark:bg-white/[0.04] dark:text-[#555]">
              {queryResult.rows.length} rows · {queryResult.execution_ms}ms
            </div>
            <div className="max-h-60 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#e5e5e5] text-[#888] dark:border-white/[0.08] dark:text-[#555]">
                  <tr>
                    {queryResult.columns.map((c) => (
                      <th key={c} className="px-4 py-2 font-mono font-medium">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ebebeb] dark:divide-white/[0.05]">
                  {queryResult.rows.map((r, idx) => (
                    <tr key={idx}>
                      {queryResult.columns.map((c) => (
                        <td key={c} className="px-4 py-1.5 font-mono tabular-nums text-[#555] dark:text-[#aaa]">
                          {formatNumber(r[c])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-3">
        <h3 className="font-mono text-[11px] tracking-widest text-[#888] uppercase dark:text-[#555]">
          generated_sql_history
        </h3>
        {history.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#e5e5e5] py-10 text-center font-mono text-xs text-[#888] dark:border-white/[0.08] dark:text-[#555]">
            No SQL queries generated yet.
          </div>
        ) : (
          <div className="divide-y divide-[#e5e5e5] overflow-hidden rounded-xl border border-[#e5e5e5] bg-[#fafafa] dark:divide-white/[0.07] dark:border-white/[0.08] dark:bg-white/[0.03] backdrop-blur-xl">
            {history.map((item) => (
              <div key={item.id} className="p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium">{item.question}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSqlInput(item.sql_query || '')}
                      className="font-mono text-[11px] text-[#666] hover:text-black dark:text-[#777] dark:hover:text-white"
                    >
                      load
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText(item.id, item.sql_query || '')}
                      className="inline-flex items-center gap-1 rounded border border-[#e5e5e5] px-2 py-0.5 font-mono text-[11px] text-[#666] hover:border-[#ccc] dark:border-white/[0.08] dark:text-[#777]"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="h-3 w-3 text-[#D4FF3F]" /> copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" /> copy
                        </>
                      )}
                    </button>
                  </div>
                </div>
                <pre className="overflow-x-auto rounded-lg border border-[#e5e5e5] bg-white p-3 font-mono text-[11px] text-[#222] dark:border-white/[0.08] dark:bg-black/30 dark:text-[#c8c8c8]">
                  {item.sql_query}
                </pre>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
