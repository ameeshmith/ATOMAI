import React from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DatasetProfile } from '../../types';
import { formatNumber } from '../../lib/utils';

interface OverviewTabProps {
  profile: DatasetProfile;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({ profile }) => {
  return (
    <div className="space-y-6">
      <div className="grid divide-y divide-[#e5e5e5] overflow-hidden rounded-xl border border-[#e5e5e5] bg-[#fafafa] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-5 dark:divide-white/[0.07] dark:border-white/[0.08] dark:bg-white/[0.03] backdrop-blur-xl">
        <div className="p-4">
          <div className="font-mono text-[11px] text-[#888] dark:text-[#555]">rows</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums">
            {profile.row_count.toLocaleString()}
          </div>
        </div>

        <div className="p-4">
          <div className="font-mono text-[11px] text-[#888] dark:text-[#555]">columns</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums">
            {profile.column_count}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#888] dark:text-[#555]">
            {profile.numerical_columns.length} num · {profile.categorical_columns.length} cat ·{' '}
            {profile.datetime_columns.length} date
          </div>
        </div>

        <div className="p-4">
          <div className="font-mono text-[11px] text-[#888] dark:text-[#555]">missing</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums">
            {profile.missing_values.toLocaleString()}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#888] dark:text-[#555]">
            {profile.missing_pct}% of cells
          </div>
        </div>

        <div className="p-4">
          <div className="font-mono text-[11px] text-[#888] dark:text-[#555]">duplicates</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums">
            {profile.duplicate_rows.toLocaleString()}
          </div>
        </div>

        <div className="p-4">
          <div className="font-mono text-[11px] text-[#888] dark:text-[#555]">quality_score</div>
          <div className="mt-1 font-mono text-xl font-semibold text-[#D4FF3F] tabular-nums">
            {profile.data_quality_score}
            <span className="text-xs font-normal text-[#888] dark:text-[#555]">/100</span>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#e5e5e5] bg-[#fafafa] dark:border-white/[0.08] dark:bg-white/[0.03] backdrop-blur-xl">
        <div className="flex items-center justify-between border-b border-[#e5e5e5] bg-[#f2f2f2] px-4 py-2.5 dark:border-white/[0.08] dark:bg-white/[0.04]">
          <span className="font-mono text-xs text-[#666] dark:text-[#888]">schema_statistics</span>
          <span className="font-mono text-[11px] text-[#888] dark:text-[#555]">
            {profile.columns.length} columns
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#e5e5e5] text-[#888] dark:border-white/[0.08] dark:text-[#555]">
              <tr>
                <th className="px-4 py-2 font-mono font-medium">column</th>
                <th className="px-4 py-2 font-mono font-medium">type</th>
                <th className="px-4 py-2 font-mono font-medium">missing</th>
                <th className="px-4 py-2 font-mono font-medium">unique</th>
                <th className="px-4 py-2 font-mono font-medium">mean</th>
                <th className="px-4 py-2 font-mono font-medium">median</th>
                <th className="px-4 py-2 font-mono font-medium">std</th>
                <th className="px-4 py-2 font-mono font-medium">range</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ebebeb] dark:divide-white/[0.05]">
              {profile.columns.map((col) => (
                <tr key={col.name} className="hover:bg-[#f0f0f0] dark:hover:bg-white/[0.04]">
                  <td className="px-4 py-2.5 font-mono font-medium">{col.name}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-[#666] dark:text-[#888]">
                    {col.semantic_type}
                  </td>
                  <td className="px-4 py-2.5 font-mono tabular-nums text-[#666] dark:text-[#888]">
                    {col.missing_count > 0 ? (
                      <span className="text-amber-500">
                        {col.missing_count} ({col.missing_pct}%)
                      </span>
                    ) : (
                      '0'
                    )}
                  </td>
                  <td className="px-4 py-2.5 font-mono tabular-nums text-[#666] dark:text-[#888]">
                    {col.unique_count.toLocaleString()}
                  </td>
                  <td className="px-4 py-2.5 font-mono tabular-nums text-[#666] dark:text-[#888]">
                    {formatNumber(col.mean)}
                  </td>
                  <td className="px-4 py-2.5 font-mono tabular-nums text-[#666] dark:text-[#888]">
                    {formatNumber(col.median)}
                  </td>
                  <td className="px-4 py-2.5 font-mono tabular-nums text-[#666] dark:text-[#888]">
                    {formatNumber(col.std)}
                  </td>
                  <td className="px-4 py-2.5 font-mono tabular-nums text-[#888] dark:text-[#555]">
                    {col.min !== null ? `${formatNumber(col.min)} → ${formatNumber(col.max)}` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#e5e5e5] bg-[#fafafa] dark:border-white/[0.08] dark:bg-white/[0.03] backdrop-blur-xl">
        <div className="border-b border-[#e5e5e5] bg-[#f2f2f2] px-4 py-2.5 font-mono text-xs text-[#666] dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-[#888]">
          distributions
        </div>
        <div className="grid divide-y divide-[#e5e5e5] md:grid-cols-2 md:divide-x lg:grid-cols-3 dark:divide-white/[0.07]">
          {profile.columns
            .filter((c) => c.histogram.length > 0 || c.top_values.length > 0)
            .slice(0, 6)
            .map((col) => (
              <div key={col.name} className="p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="font-mono text-xs font-medium">{col.name}</span>
                  <span className="font-mono text-[10px] text-[#888] dark:text-[#555]">
                    {col.histogram.length > 0 ? 'histogram' : 'top_values'}
                  </span>
                </div>

                {col.histogram.length > 0 ? (
                  <div className="h-32 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={col.histogram}>
                        <XAxis dataKey="bin" hide />
                        <YAxis hide />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: 'rgba(15,15,16,0.92)',
                            border: '1px solid #262626',
                            borderRadius: '6px',
                            fontSize: '11px',
                            color: '#fff',
                          }}
                        />
                        <Bar dataKey="count" fill="#D4FF3F" radius={[2, 2, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {col.top_values.slice(0, 4).map((tv) => (
                      <div key={tv.value} className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="truncate text-[#444] dark:text-[#ccc]">{tv.value}</span>
                          <span className="font-mono text-[#888] tabular-nums dark:text-[#555]">
                            {tv.count.toLocaleString()} ({tv.pct}%)
                          </span>
                        </div>
                        <div className="h-1 w-full overflow-hidden rounded-full bg-[#e5e5e5] dark:bg-white/10">
                          <div
                            className="h-full bg-[#D4FF3F]/80"
                            style={{ width: `${Math.min(100, tv.pct)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
        </div>
      </div>
    </div>
  );
};
