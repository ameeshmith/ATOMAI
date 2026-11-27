import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Loader2,
  Send,
  Sparkles,
} from 'lucide-react';
import { analyticsApi } from '../../lib/api';
import { downloadCsv, formatNumber } from '../../lib/utils';
import type { ConversationMessage, WorkflowStep } from '../../types';
import { AgentActivityPanel } from '../agent/AgentActivityPanel';
import { ChartRenderer } from '../charts/ChartRenderer';

interface AskAtomTabProps {
  datasetId: string;
  onAnalysisComplete?: () => void;
}

const PERSONA_PROMPTS: Record<string, { label: string; prompts: string[] }> = {
  general: {
    label: 'Data Analyst',
    prompts: [
      'Which category generates the most revenue?',
      'Show monthly revenue trend',
      'Identify unusual values',
      'What are the strongest correlations?',
      'Forecast revenue for the next 3 months',
    ],
  },
  business: {
    label: 'Business Analyst',
    prompts: [
      'Which category generates the most revenue?',
      'Compare average revenue by region',
      'Show monthly revenue trend',
      'Give me a summary of this dataset',
    ],
  },
  crm: {
    label: 'CRM Analyst',
    prompts: [
      'What is our repeat customer rate and top customers?',
      'Compare revenue by region',
      'Identify unusual customer orders',
    ],
  },
  accounting: {
    label: 'CA / Accountant',
    prompts: [
      "Run Benford's Law first-digit audit on revenue",
      'Check invoice reconciliation and duplicate IDs',
      'Identify unusual values',
    ],
  },
  tax: {
    label: 'Tax / GST',
    prompts: [
      'Check place-of-supply compliance and missing cities',
      'Show taxable revenue breakdown by region',
      'Check invoice reconciliation and duplicate IDs',
    ],
  },
};

export const AskAtomTab: React.FC<AskAtomTabProps> = ({ datasetId, onAnalysisComplete }) => {
  const [persona, setPersona] = useState<string>('general');
  const SUGGESTED_QUESTIONS = PERSONA_PROMPTS[persona]?.prompts || PERSONA_PROMPTS.general.prompts;
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [liveSteps, setLiveSteps] = useState<WorkflowStep[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    analyticsApi.getConversation(datasetId).then((res) => {
      setConversationId(res.conversation_id);
      setMessages(res.messages);
      if (res.messages.length) {
        const lastAssistant = [...res.messages].reverse().find((m) => m.role === 'assistant');
        if (lastAssistant?.workflow_steps?.length) {
          setLiveSteps(lastAssistant.workflow_steps);
        }
      }
    });
  }, [datasetId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleSend = async (questionText?: string) => {
    const q = (questionText ?? input).trim();
    if (!q || isLoading) return;

    setInput('');
    const tempUserMsg: ConversationMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: q,
      table_columns: [],
      table_data: [],
      insights: [],
      workflow_steps: [],
    };
    setMessages((prev) => [...prev, tempUserMsg]);
    setIsLoading(true);

    const jobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setLiveSteps([
      { id: 'understand', label: 'Understanding question', status: 'running' },
      { id: 'schema', label: 'Inspecting dataset schema', status: 'pending' },
      { id: 'select', label: 'Selecting analytical operation', status: 'pending' },
      { id: 'generate', label: 'Generating query & parameters', status: 'pending' },
      { id: 'execute', label: 'Executing analysis', status: 'pending' },
      { id: 'visualize', label: 'Generating visualisation', status: 'pending' },
      { id: 'explain', label: 'Preparing explanation', status: 'pending' },
    ]);

    const pollInterval = setInterval(async () => {
      try {
        const steps = await analyticsApi.getJobProgress(jobId);
        setLiveSteps(steps);
      } catch {
        // Ignore transient poll errors
      }
    }, 350);

    try {
      const resp = await analyticsApi.chat({
        dataset_id: datasetId,
        question: q,
        conversation_id: conversationId,
        job_id: jobId,
        persona,
      });

      setConversationId(resp.conversation_id);
      setLiveSteps(resp.workflow_steps);

      const assistantMsg: ConversationMessage = {
        id: resp.message_id,
        role: 'assistant',
        content: resp.answer,
        sql_query: resp.sql_query,
        operation_type: resp.operation_type,
        chart: resp.chart,
        table_columns: resp.table_columns,
        table_data: resp.table_data,
        insights: resp.insights,
        follow_up_questions: resp.follow_up_questions,
        workflow_steps: resp.workflow_steps,
      };
      setMessages((prev) => [...prev, assistantMsg]);
      onAnalysisComplete?.();
    } catch (err: unknown) {
      const errMsg =
        err instanceof Error ? err.message : 'An unexpected error occurred while analyzing.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: `Could not complete analysis: ${errMsg}`,
          table_columns: [],
          table_data: [],
          insights: [],
          workflow_steps: [],
        },
      ]);
    } finally {
      clearInterval(pollInterval);
      setIsLoading(false);
    }
  };

  const copySql = (id: string, sql: string) => {
    navigator.clipboard.writeText(sql);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  return (
    <div className="grid overflow-hidden rounded-xl border border-[#e5e5e5] bg-white lg:grid-cols-12 dark:border-white/[0.08] dark:bg-white/[0.03] backdrop-blur-xl">
      <div className="flex flex-col lg:col-span-8">
        <div
          className="flex-1 space-y-6 overflow-y-auto p-5"
          style={{ maxHeight: '620px', minHeight: '440px' }}
        >
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center">
              <Sparkles className="mb-3 h-5 w-5 text-[#888] dark:text-[#666]" />
              <h3 className="text-sm font-medium">Ask Atom AI anything</h3>
              <p className="mt-1 max-w-md text-xs text-[#888] dark:text-[#555]">
                Ask questions in plain English. Atom AI inspects your schema, runs DuckDB SQL or
                Python statistical models, and explains the results.
              </p>

              <div className="mt-6 flex max-w-xl flex-wrap justify-center gap-2">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleSend(q)}
                    className="rounded-md border border-[#e5e5e5] bg-[#fafafa] px-3 py-1.5 text-xs text-[#555] transition hover:border-[#ccc] hover:text-black dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-[#888] dark:hover:border-[#333] dark:hover:text-white"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                {msg.role === 'user' ? (
                  <div className="max-w-xl rounded-lg bg-black px-3.5 py-2 text-xs font-medium text-white dark:bg-[#D4FF3F] dark:text-black">
                    {msg.content}
                  </div>
                ) : (
                  <div className="w-full space-y-3 border-l border-[#e5e5e5] pl-4 dark:border-white/[0.08]">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-[#D4FF3F]">
                      {msg.operation_type || 'analysis'}
                    </div>

                    <p className="text-sm leading-relaxed text-[#222] dark:text-[#d4d4d4]">
                      {msg.content}
                    </p>

                    {msg.insights && msg.insights.length > 0 && (
                      <ul className="space-y-1 text-xs text-[#666] dark:text-[#888]">
                        {msg.insights.map((ins, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#D4FF3F]" />
                            <span>{ins}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {msg.chart && <ChartRenderer spec={msg.chart} height={260} />}

                    {msg.sql_query && (
                      <div className="overflow-hidden rounded-lg border border-[#e5e5e5] bg-[#f8f8f8] p-3 text-xs dark:border-white/[0.08] dark:bg-black/30">
                        <div className="mb-1.5 flex items-center justify-between text-[11px] text-[#888] dark:text-[#555]">
                          <span className="flex items-center gap-1.5 font-mono">
                            <Code2 className="h-3.5 w-3.5" />
                            duckdb_sql
                          </span>
                          <button
                            type="button"
                            onClick={() => copySql(msg.id, msg.sql_query!)}
                            className="inline-flex items-center gap-1 font-mono hover:text-black dark:hover:text-white"
                          >
                            {copiedId === msg.id ? (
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
                        <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-[#222] dark:text-[#c8c8c8]">
                          {msg.sql_query}
                        </pre>
                      </div>
                    )}

                    {msg.table_data && msg.table_data.length > 0 && (
                      <div className="overflow-hidden rounded-lg border border-[#e5e5e5] dark:border-white/[0.08]">
                        <div className="flex items-center justify-between border-b border-[#e5e5e5] bg-[#f5f5f5] px-3 py-1.5 text-xs dark:border-white/[0.08] dark:bg-white/[0.04]">
                          <span className="font-mono text-[11px] text-[#888] dark:text-[#555]">
                            {msg.table_data.length} rows
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              downloadCsv(
                                `atom_ai_result_${msg.id.slice(0, 6)}.csv`,
                                msg.table_columns,
                                msg.table_data
                              )
                            }
                            className="inline-flex items-center gap-1 font-mono text-[11px] text-[#666] hover:text-black dark:text-[#888] dark:hover:text-white"
                          >
                            <Download className="h-3 w-3" />
                            csv
                          </button>
                        </div>
                        <div className="max-h-44 overflow-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="border-b border-[#e5e5e5] text-[#888] dark:border-white/[0.08] dark:text-[#555]">
                              <tr>
                                {msg.table_columns.map((c) => (
                                  <th key={c} className="px-3 py-1.5 font-mono font-medium">
                                    {c}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#ebebeb] dark:divide-white/[0.05]">
                              {msg.table_data.slice(0, 10).map((r, ri) => (
                                <tr key={ri}>
                                  {msg.table_columns.map((c) => (
                                    <td key={c} className="px-3 py-1.5 font-mono tabular-nums text-[#555] dark:text-[#aaa]">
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

                    {msg.follow_up_questions && msg.follow_up_questions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {msg.follow_up_questions.map((fq) => (
                          <button
                            key={fq}
                            type="button"
                            onClick={() => handleSend(fq)}
                            className="rounded border border-[#e5e5e5] px-2.5 py-1 text-[11px] text-[#666] transition hover:border-[#ccc] hover:text-black dark:border-white/[0.08] dark:text-[#777] dark:hover:border-[#444] dark:hover:text-white"
                          >
                            {fq}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}

          {isLoading && (
            <div className="flex items-center gap-2 font-mono text-xs text-[#888] dark:text-[#555]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              running analytical workflow...
            </div>
          )}
          <div ref={endRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="border-t border-[#e5e5e5] bg-[#fafafa] p-3 dark:border-white/[0.08] dark:bg-white/[0.02]"
        >
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            {Object.entries(PERSONA_PROMPTS).map(([key, cfg]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPersona(key)}
                className={`rounded px-2 py-0.5 font-mono text-[10px] transition ${
                  persona === key
                    ? 'bg-[#D4FF3F] font-medium text-black'
                    : 'border border-white/[0.08] text-zinc-400 hover:text-white'
                }`}
              >
                {cfg.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question about your dataset..."
              disabled={isLoading}
              className="flex-1 rounded-md border border-[#e5e5e5] bg-white px-3 py-2 text-xs outline-none focus:border-black dark:border-white/[0.08] dark:bg-black/30 dark:focus:border-[#D4FF3F]/50"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="inline-flex items-center gap-1.5 rounded-md bg-black px-3.5 py-2 font-mono text-xs font-medium text-white transition hover:bg-[#222] disabled:opacity-40 dark:bg-[#D4FF3F] dark:text-black dark:hover:bg-[#c4ef2f]"
            >
              <Send className="h-3.5 w-3.5" />
              Ask
            </button>
          </div>
        </form>
      </div>

      <div className="divide-y divide-[#e5e5e5] border-t border-[#e5e5e5] bg-[#fafafa] lg:col-span-4 lg:border-t-0 lg:border-l dark:divide-white/[0.07] dark:border-white/[0.08] dark:bg-white/[0.02]">
        <div className="p-4">
          <AgentActivityPanel steps={liveSteps} isRunning={isLoading} />
        </div>

        <div className="p-4">
          <h4 className="mb-2.5 font-mono text-[11px] font-medium uppercase tracking-wider text-[#666] dark:text-[#888]">
            quick_prompts
          </h4>
          <div className="divide-y divide-[#ebebeb] border-t border-b border-[#ebebeb] dark:divide-white/[0.05] dark:border-white/[0.05]">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={isLoading}
                onClick={() => handleSend(q)}
                className="block w-full py-2 text-left text-xs text-[#666] transition hover:text-black disabled:opacity-50 dark:text-[#777] dark:hover:text-white"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
