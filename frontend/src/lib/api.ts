import axios from 'axios';
import type {
  AnalysisHistoryItem,
  ChartType,
  ChatResponse,
  ConversationMessage,
  DatasetPreviewResponse,
  DatasetProfile,
  DatasetSummary,
  InsightItem,
  ReportMetadata,
  SettingsStatus,
  WorkflowStep,
} from '../types';

const envUrl = import.meta.env.VITE_API_URL as string | undefined;
const isLocalHost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
const API_BASE =
  envUrl && (isLocalHost || (!envUrl.includes('127.0.0.1') && !envUrl.includes('localhost')))
    ? envUrl
    : '/api';

export const api = axios.create({
  baseURL: API_BASE,
  timeout: 60000,
});

export const datasetApi = {
  list: async (): Promise<DatasetSummary[]> => {
    const { data } = await api.get<DatasetSummary[]>('/datasets');
    return data;
  },
  get: async (id: string): Promise<DatasetSummary> => {
    const { data } = await api.get<DatasetSummary>(`/datasets/${id}`);
    return data;
  },
  upload: async (file: File): Promise<DatasetSummary> => {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await api.post<DatasetSummary>('/datasets/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  profile: async (id: string): Promise<DatasetProfile> => {
    const { data } = await api.get<DatasetProfile>(`/datasets/${id}/profile`);
    return data;
  },
  insights: async (id: string): Promise<InsightItem[]> => {
    const { data } = await api.get<InsightItem[]>(`/datasets/${id}/insights`);
    return data;
  },
  preview: async (
    id: string,
    params: {
      page?: number;
      page_size?: number;
      search?: string;
      sort_by?: string;
      sort_dir?: 'asc' | 'desc';
      filter_col?: string;
      filter_val?: string;
    }
  ): Promise<DatasetPreviewResponse> => {
    const { data } = await api.get<DatasetPreviewResponse>(`/datasets/${id}/preview`, { params });
    return data;
  },
  remove: async (id: string): Promise<void> => {
    await api.delete(`/datasets/${id}`);
  },
};

export const analyticsApi = {
  chat: async (payload: {
    dataset_id: string;
    question: string;
    conversation_id?: string | null;
    job_id?: string;
    persona?: string;
  }): Promise<ChatResponse> => {
    const { data } = await api.post<ChatResponse>('/analytics/chat', payload);
    return data;
  },
  getJobProgress: async (jobId: string): Promise<WorkflowStep[]> => {
    const { data } = await api.get<WorkflowStep[]>(`/analytics/jobs/${jobId}`);
    return data;
  },
  getConversation: async (
    datasetId: string
  ): Promise<{ conversation_id: string | null; messages: ConversationMessage[] }> => {
    const { data } = await api.get(`/analytics/conversations/${datasetId}`);
    return data;
  },
  querySql: async (datasetId: string, sql: string) => {
    const { data } = await api.post<{
      columns: string[];
      rows: Record<string, unknown>[];
      row_count: number;
      execution_ms: number;
      sql: string;
    }>('/analytics/query', { dataset_id: datasetId, sql });
    return data;
  },
  visualize: async (
    datasetId: string,
    prompt: string,
    preferredChartType?: ChartType
  ) => {
    const { data } = await api.post('/analytics/visualize', {
      dataset_id: datasetId,
      prompt,
      preferred_chart_type: preferredChartType,
    });
    return data;
  },
  history: async (datasetId?: string): Promise<AnalysisHistoryItem[]> => {
    const { data } = await api.get<AnalysisHistoryItem[]>('/analytics/history', {
      params: datasetId ? { dataset_id: datasetId } : undefined,
    });
    return data;
  },
};

export const reportsApi = {
  list: async (): Promise<ReportMetadata[]> => {
    const { data } = await api.get<ReportMetadata[]>('/reports');
    return data;
  },
  generate: async (datasetId: string, title?: string): Promise<ReportMetadata> => {
    const { data } = await api.post<ReportMetadata>('/reports/generate', {
      dataset_id: datasetId,
      title,
    });
    return data;
  },
  getDownloadUrl: (reportId: string): string => `${API_BASE}/reports/${reportId}`,
};

export const settingsApi = {
  status: async (): Promise<SettingsStatus> => {
    const { data } = await api.get<SettingsStatus>('/settings');
    return data;
  },
};
