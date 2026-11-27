import React from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  Lightbulb,
  TrendingUp,
} from 'lucide-react';
import type { InsightItem } from '../../types';

interface InsightsTabProps {
  insights: InsightItem[];
}

const CATEGORY_META: Record<
  InsightItem['category'],
  { icon: React.ElementType; color: string }
> = {
  Trends: { icon: TrendingUp, color: 'text-[#D4FF3F]' },
  Anomalies: { icon: AlertTriangle, color: 'text-amber-500' },
  Correlations: { icon: Activity, color: 'text-[#888] dark:text-[#aaa]' },
  Performance: { icon: Award, color: 'text-[#D4FF3F]' },
  Opportunities: { icon: Lightbulb, color: 'text-[#888] dark:text-[#aaa]' },
};

export const InsightsTab: React.FC<InsightsTabProps> = ({ insights }) => {
  if (!insights.length) {
    return (
      <div className="border-t border-b border-[#e5e5e5] py-14 text-center font-mono text-xs text-[#888] dark:border-white/[0.08] dark:text-[#555]">
        No automated insights were generated for this dataset.
      </div>
    );
  }

  return (
    <div className="divide-y divide-[#e5e5e5] overflow-hidden rounded-xl border border-[#e5e5e5] bg-[#fafafa] dark:divide-white/[0.07] dark:border-white/[0.08] dark:bg-white/[0.03] backdrop-blur-xl">
      {insights.map((ins) => {
        const meta = CATEGORY_META[ins.category] || CATEGORY_META.Performance;
        const Icon = meta.icon;
        return (
          <div
            key={ins.id}
            className="flex flex-col justify-between gap-4 px-5 py-4 sm:flex-row sm:items-start"
          >
            <div className="flex items-start gap-3.5">
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${meta.color}`} />
              <div>
                <span className={`font-mono text-[10px] uppercase tracking-wider ${meta.color}`}>
                  {ins.category}
                </span>
                <h4 className="mt-1 text-sm font-medium">{ins.title}</h4>
                <p className="mt-1 text-xs leading-relaxed text-[#666] dark:text-[#777]">
                  {ins.description}
                </p>
              </div>
            </div>
            {ins.metric_value && (
              <div className="shrink-0 font-mono text-sm font-semibold tabular-nums sm:text-right">
                {ins.metric_value}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
