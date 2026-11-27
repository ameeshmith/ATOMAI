import React from 'react';
import { AlertCircle, CheckCircle2, Circle, Loader2 } from 'lucide-react';
import type { WorkflowStep } from '../../types';

interface AgentActivityPanelProps {
  steps: WorkflowStep[];
  isRunning: boolean;
}

export const AgentActivityPanel: React.FC<AgentActivityPanelProps> = ({ steps, isRunning }) => {
  if (!steps.length) {
    return (
      <div className="font-mono text-[11px] text-[#888] dark:text-[#555]">
        Ask a question to trace the LangGraph execution steps.
      </div>
    );
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isRunning ? 'animate-pulse bg-[#D4FF3F]' : 'bg-[#D4FF3F]'
            }`}
          />
          <h4 className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#666] dark:text-[#888]">
            agent_execution
          </h4>
        </div>
        <span className="font-mono text-[11px] text-[#888] dark:text-[#555]">
          {isRunning ? 'running' : 'done'}
        </span>
      </div>

      <div className="space-y-2.5">
        {steps.map((step) => (
          <div key={step.id} className="flex items-start gap-2.5">
            <div className="mt-0.5 shrink-0">
              {step.status === 'completed' && (
                <CheckCircle2 className="h-3.5 w-3.5 text-[#D4FF3F]" />
              )}
              {step.status === 'running' && (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-black dark:text-white" />
              )}
              {step.status === 'pending' && (
                <Circle className="h-3.5 w-3.5 text-[#ccc] dark:text-[#333]" />
              )}
              {step.status === 'error' && <AlertCircle className="h-3.5 w-3.5 text-red-500" />}
            </div>
            <div className="min-w-0 flex-1">
              <div
                className={`text-xs ${
                  step.status === 'pending'
                    ? 'text-[#aaa] dark:text-[#444]'
                    : step.status === 'error'
                      ? 'text-red-500'
                      : 'text-black dark:text-[#d4d4d4]'
                }`}
              >
                {step.label}
              </div>
              {step.detail && (
                <div className="truncate font-mono text-[11px] text-[#888] dark:text-[#555]">
                  {step.detail}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
