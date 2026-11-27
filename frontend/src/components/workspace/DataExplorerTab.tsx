import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Filter, Search } from 'lucide-react';
import { datasetApi } from '../../lib/api';
import type { DatasetPreviewResponse, DatasetProfile } from '../../types';
import { formatNumber } from '../../lib/utils';

interface DataExplorerTabProps {
  datasetId: string;
  profile: DatasetProfile;
}

export const DataExplorerTab: React.FC<DataExplorerTabProps> = ({ datasetId, profile }) => {
  const [data, setData] = useState<DatasetPreviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sortBy, setSortBy] = useState<string>('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [filterCol, setFilterCol] = useState('');
  const [filterVal, setFilterVal] = useState('');

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 280);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    datasetApi
      .preview(datasetId, {
        page,
        page_size: 25,
        search: debouncedSearch || undefined,
        sort_by: sortBy || undefined,
        sort_dir: sortDir,
        filter_col: filterCol || undefined,
        filter_val: filterVal || undefined,
      })
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [datasetId, page, debouncedSearch, sortBy, sortDir, filterCol, filterVal]);

  const handleSort = (colName: string) => {
    if (sortBy === colName) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(colName);
      setSortDir('asc');
    }
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e5e5e5] bg-[#fafafa] p-3 dark:border-white/[0.08] dark:bg-white/[0.03] backdrop-blur-xl">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#888]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search across all columns..."
            className="w-full rounded-md border border-[#e5e5e5] bg-white py-1.5 pr-3 pl-8 text-xs outline-none focus:border-black dark:border-white/[0.08] dark:bg-black/30 dark:focus:border-[#D4FF3F]/50"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Filter className="h-3.5 w-3.5 text-[#888]" />
          <select
            value={filterCol}
            onChange={(e) => {
              setFilterCol(e.target.value);
              setPage(1);
            }}
            className="rounded-md border border-[#e5e5e5] bg-white px-2.5 py-1.5 font-mono text-xs outline-none dark:border-white/[0.08] dark:bg-black/30"
          >
            <option value="">filter_column...</option>
            {profile.columns.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
          {filterCol && (
            <input
              type="text"
              value={filterVal}
              onChange={(e) => {
                setFilterVal(e.target.value);
                setPage(1);
              }}
              placeholder="contains..."
              className="w-36 rounded-md border border-[#e5e5e5] bg-white px-2.5 py-1.5 text-xs outline-none dark:border-white/[0.08] dark:bg-black/30"
            />
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#e5e5e5] bg-white dark:border-white/[0.08] dark:bg-white/[0.03] backdrop-blur-xl">
        <div className="max-h-[540px] overflow-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 bg-[#f5f5f5] text-[#666] dark:bg-white/[0.04] dark:text-[#aaa]">
              <tr>
                {(data?.columns || profile.columns.map((c) => ({ name: c.name, type: c.semantic_type }))).map(
                  (col) => (
                    <th
                      key={col.name}
                      onClick={() => handleSort(col.name)}
                      className="cursor-pointer border-b border-r border-[#e5e5e5] px-3.5 py-2.5 font-medium whitespace-nowrap select-none hover:bg-[#ebebeb] last:border-r-0 dark:border-white/[0.08] dark:hover:bg-white/[0.06]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="font-mono text-black dark:text-[#d4d4d4]">{col.name}</div>
                          <div className="font-mono text-[10px] font-normal text-[#888] dark:text-[#555]">
                            {col.type}
                          </div>
                        </div>
                        {sortBy === col.name &&
                          (sortDir === 'asc' ? (
                            <ArrowUp className="h-3 w-3" />
                          ) : (
                            <ArrowDown className="h-3 w-3" />
                          ))}
                      </div>
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ebebeb] dark:divide-white/[0.05]">
              {loading ? (
                <tr>
                  <td colSpan={profile.column_count} className="py-12 text-center font-mono text-[#888]">
                    loading records...
                  </td>
                </tr>
              ) : !data?.rows.length ? (
                <tr>
                  <td colSpan={profile.column_count} className="py-12 text-center font-mono text-[#888]">
                    no matching records found.
                  </td>
                </tr>
              ) : (
                data.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#fafafa] dark:hover:bg-white/[0.04]">
                    {data.columns.map((col) => {
                      const val = row[col.name];
                      const isMissing = val === null || val === undefined || val === '';
                      return (
                        <td
                          key={col.name}
                          className={`border-r border-[#f0f0f0] px-3.5 py-2 whitespace-nowrap last:border-r-0 dark:border-white/[0.05] ${
                            isMissing
                              ? 'bg-amber-500/10 font-mono text-[11px] italic text-amber-500'
                              : col.type === 'numerical'
                                ? 'font-mono tabular-nums text-[#333] dark:text-[#ccc]'
                                : 'text-[#555] dark:text-[#999]'
                          }`}
                        >
                          {isMissing ? 'NULL' : formatNumber(val)}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-[#e5e5e5] bg-[#fafafa] px-4 py-2.5 font-mono text-xs text-[#666] dark:border-white/[0.08] dark:bg-white/[0.02] dark:text-[#666]">
          <div>
            page {data?.page || 1} / {data?.total_pages || 1} ·{' '}
            {data?.total_rows.toLocaleString() || 0} rows
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded border border-[#e5e5e5] bg-white px-2.5 py-1 disabled:opacity-40 hover:border-[#ccc] dark:border-white/[0.08] dark:bg-black/30 dark:hover:border-[#444]"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              prev
            </button>
            <button
              type="button"
              disabled={!data || page >= data.total_pages}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1 rounded border border-[#e5e5e5] bg-white px-2.5 py-1 disabled:opacity-40 hover:border-[#ccc] dark:border-white/[0.08] dark:bg-black/30 dark:hover:border-[#444]"
            >
              next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
