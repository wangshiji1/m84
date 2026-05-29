import type {
  SimulationConfig,
  SimulationTask,
  ConvergenceData,
  FlowFieldResult,
  SedimentResult,
  TimeSeriesResult,
  SimulationResult,
  SimulationSummary,
  BatchTask,
  Report,
  ReportConfig,
  SimulationTemplate,
  RiskAssessment,
} from '../../shared/types';

const BASE = '/api';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${url}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const json = await res.json();
  if (!json.success) throw new Error(json.error || '请求失败');
  return json.data as T;
}

export const api = {
  simulations: {
    create: (config?: Partial<SimulationConfig>) =>
      request<SimulationTask>('/simulations', { method: 'POST', body: JSON.stringify(config || {}) }),
    list: () =>
      request<SimulationTask[]>('/simulations'),
    get: (id: string) =>
      request<SimulationTask>(`/simulations/${id}`),
    start: (id: string) =>
      request<SimulationTask>(`/simulations/${id}/start`, { method: 'POST' }),
    pause: (id: string) =>
      request<SimulationTask>(`/simulations/${id}/pause`, { method: 'POST' }),
    resume: (id: string) =>
      request<SimulationTask>(`/simulations/${id}/resume`, { method: 'POST' }),
    stop: (id: string) =>
      request<SimulationTask>(`/simulations/${id}/stop`, { method: 'POST' }),
    progress: (id: string) =>
      request<{ progress: number; status: string; currentStep: number; totalSteps: number; errorMessage?: string; divergenceCount: number; lastError: string | null }>(`/simulations/${id}/progress`),
    convergence: (id: string) =>
      request<ConvergenceData[]>(`/simulations/${id}/convergence`),
    results: (id: string) =>
      request<SimulationResult>(`/simulations/${id}/results`),
    flowResult: (id: string) =>
      request<FlowFieldResult>(`/simulations/${id}/results/flow`),
    sedimentResult: (id: string) =>
      request<SedimentResult>(`/simulations/${id}/results/sediment`),
    timeSeries: (id: string) =>
      request<TimeSeriesResult[]>(`/simulations/${id}/results/timeseries`),
    delete: (id: string) =>
      request<void>(`/simulations/${id}`, { method: 'DELETE' }),
  },
  batch: {
    create: (name: string, configs: SimulationConfig[]) =>
      request<BatchTask>('/batch', { method: 'POST', body: JSON.stringify({ name, configs }) }),
    get: (id: string) =>
      request<BatchTask & { progress: number; status: string; details: any[] }>(`/batch/${id}`),
    start: (id: string) =>
      request<BatchTask>(`/batch/${id}/start`, { method: 'POST' }),
    stop: (id: string) =>
      request<BatchTask>(`/batch/${id}/stop`, { method: 'POST' }),
  },
  reports: {
    generate: (config: ReportConfig) =>
      request<Report>('/reports/generate', { method: 'POST', body: JSON.stringify(config) }),
    get: (id: string) =>
      request<Report>(`/reports/${id}`),
    download: (id: string) =>
      `${BASE}/reports/${id}/download`,
  },
  templates: {
    list: (category?: string) =>
      request<SimulationTemplate[]>(`/templates${category ? `?category=${category}` : ''}`),
    get: (id: string) =>
      request<SimulationTemplate>(`/templates/${id}`),
    create: (data: { name: string; description: string; category: SimulationTemplate['category']; config: Partial<SimulationConfig> }) =>
      request<SimulationTemplate>('/templates', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: Partial<Omit<SimulationTemplate, 'id' | 'createdAt' | 'isBuiltIn'>>) =>
      request<SimulationTemplate>(`/templates/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) =>
      request<void>(`/templates/${id}`, { method: 'DELETE' }),
  },
  risk: {
    getThresholds: () =>
      request<any>('/risk/thresholds'),
    assessTask: (taskId: string) =>
      request<RiskAssessment>(`/risk/task/${taskId}`),
  },
};
