export type SemanticType = 'numerical' | 'categorical' | 'datetime' | 'boolean' | 'text';

export interface ColumnProfile {
  name: string;
  dtype: string;
  semantic_type: SemanticType;
  non_null_count: number;
  missing_count: number;
  missing_pct: number;
  unique_count: number;
  mean: number | null;
  median: number | null;
  std: number | null;
  min: string | number | null;
  max: string | number | null;
  q25: number | null;
  q75: number | null;
  top_values: { value: string; count: number; pct: number }[];
  histogram: { bin: string; start: number; end: number; count: number }[];
}

export interface DatasetProfile {
  dataset_id: string;
  name: string;
  row_count: number;
  column_count: number;
  missing_values: number;
  missing_pct: number;
  duplicate_rows: number;
  data_quality_score: number;
  numerical_columns: string[];
  categorical_columns: string[];
  datetime_columns: string[];
  columns: ColumnProfile[];
  correlations: { x: string; y: string; value: number }[];
}

export interface DatasetSummary {
  id: string;
  name: string;
  filename: string;
  file_type: string;
  row_count: number;
  column_count: number;
  missing_values: number;
  duplicate_rows: number;
  data_quality_score: number;
  is_sample: boolean;
  created_at: string;
}

export interface DatasetPreviewResponse {
  dataset_id: string;
  columns: { name: string; type: SemanticType }[];
  rows: Record<string, unknown>[];
  total_rows: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export type ChartType = 'line' | 'bar' | 'pie' | 'scatter' | 'histogram' | 'heatmap' | 'area';

export interface ChartSeries {
  key: string;
  label: string;
  color?: string;
}

export interface ChartSpec {
  chart_type: ChartType;
  title: string;
  subtitle?: string;
  x_key: string;
  y_keys: ChartSeries[];
  data: Record<string, unknown>[];
  x_label?: string;
  y_label?: string;
}

export interface WorkflowStep {
  id: string;
  label: string;
  status: 'pending' | 'running' | 'completed' | 'error';
  detail?: string | null;
}

export interface ChatResponse {
  conversation_id: string;
  message_id: string;
  answer: string;
  operation_type: string;
  sql_query?: string | null;
  chart?: ChartSpec | null;
  table_data: Record<string, unknown>[];
  table_columns: string[];
  insights: string[];
  follow_up_questions: string[];
  workflow_steps: WorkflowStep[];
  execution_ms: number;
  mode: string;
}

export interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sql_query?: string | null;
  operation_type?: string | null;
  chart?: ChartSpec | null;
  table_columns: string[];
  table_data: Record<string, unknown>[];
  insights: string[];
  follow_up_questions?: string[];
  workflow_steps: WorkflowStep[];
  created_at?: string;
}

export interface InsightItem {
  id: string;
  category: 'Trends' | 'Anomalies' | 'Correlations' | 'Performance' | 'Opportunities';
  title: string;
  description: string;
  metric_value?: string | null;
  severity: 'info' | 'positive' | 'warning';
}

export interface AnalysisHistoryItem {
  id: string;
  dataset_id: string;
  dataset_name: string;
  question: string;
  operation_type: string;
  sql_query?: string | null;
  summary: string;
  chart?: ChartSpec | null;
  execution_ms: number;
  mode: string;
  created_at: string;
}

export interface ReportMetadata {
  id: string;
  dataset_id: string;
  dataset_name: string;
  title: string;
  created_at: string;
  download_url: string;
}

export interface SettingsStatus {
  active_provider: string;
  is_demo_mode: boolean;
  groq_configured: boolean;
  openai_configured: boolean;
  anthropic_configured: boolean;
  model_name: string;
}
