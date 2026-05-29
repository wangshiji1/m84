import { create } from 'zustand';
import type {
  SimulationConfig,
  SimulationTask,
  SimulationStatus,
  ConvergenceData,
  FlowFieldResult,
  SedimentResult,
  TimeSeriesResult,
  SimulationSummary,
  WorkMode,
} from '../../shared/types';
import { api } from '../lib/api';

interface SimulationState {
  tasks: SimulationTask[];
  currentTaskId: string | null;
  convergenceData: ConvergenceData[];
  flowResult: FlowFieldResult | null;
  sedimentResult: SedimentResult | null;
  timeSeriesData: TimeSeriesResult[];
  summary: SimulationSummary | null;
  loading: boolean;
  error: string | null;
  config: SimulationConfig;

  fetchTasks: () => Promise<void>;
  createTask: (config?: Partial<SimulationConfig>) => Promise<SimulationTask | null>;
  startTask: (id: string) => Promise<void>;
  pauseTask: (id: string) => Promise<void>;
  resumeTask: (id: string) => Promise<void>;
  stopTask: (id: string) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  pollProgress: (id: string) => Promise<void>;
  fetchResults: (id: string) => Promise<void>;
  fetchConvergence: (id: string) => Promise<void>;
  setCurrentTask: (id: string) => void;
  setConfig: (config: SimulationConfig) => void;
  updateConfig: (partial: Partial<SimulationConfig>) => void;
  updateTerrain: (partial: Partial<SimulationConfig['terrain']>) => void;
  updateHydroSediment: (partial: Partial<SimulationConfig['hydroSediment']>) => void;
  updateBoundary: (partial: Partial<SimulationConfig['boundary']>) => void;
  updateComputation: (partial: Partial<SimulationConfig['computation']>) => void;
  setWorkMode: (mode: WorkMode) => void;
}

const defaultConfig: SimulationConfig = {
  name: '未命名方案',
  workMode: 'normal',
  terrain: {
    gridRows: 30,
    gridCols: 60,
    cellSize: 50,
    elevationData: [],
    crossSections: [
      { id: 'cs-1', position: 500, elevations: [] },
      { id: 'cs-2', position: 1500, elevations: [] },
      { id: 'cs-3', position: 2500, elevations: [] },
    ],
  },
  hydroSediment: {
    inflowHydrograph: [
      { time: 0, value: 500 },
      { time: 3600, value: 800 },
      { time: 7200, value: 600 },
      { time: 14400, value: 500 },
    ],
    sedimentConcentration: [
      { time: 0, value: 0.5 },
      { time: 3600, value: 2.0 },
      { time: 7200, value: 1.0 },
      { time: 14400, value: 0.3 },
    ],
    sedimentSizeDistribution: {
      diameters: [0.001, 0.01, 0.05, 0.1, 0.5],
      percentages: [10, 20, 40, 25, 5],
    },
    waterTemperature: 15,
  },
  boundary: {
    upstreamType: 'discharge',
    upstreamValue: [
      { time: 0, value: 500 },
      { time: 3600, value: 800 },
      { time: 7200, value: 600 },
      { time: 14400, value: 500 },
    ],
    downstreamType: 'water_level',
    downstreamValue: [
      { time: 0, value: 98 },
      { time: 3600, value: 99 },
      { time: 7200, value: 98.5 },
      { time: 14400, value: 98 },
    ],
    sedimentBoundary: {
      upstream: [
        { time: 0, value: 0.5 },
        { time: 3600, value: 2.0 },
        { time: 14400, value: 0.3 },
      ],
      downstream: [
        { time: 0, value: 0 },
        { time: 14400, value: 0 },
      ],
    },
  },
  computation: {
    timeStep: 1.0,
    totalDuration: 14400,
    convergenceTolerance: 1e-6,
    maxIterations: 100,
    parallelThreads: 4,
  },
};

export const useSimulationStore = create<SimulationState>((set, get) => ({
  tasks: [],
  currentTaskId: null,
  convergenceData: [],
  flowResult: null,
  sedimentResult: null,
  timeSeriesData: [],
  summary: null,
  loading: false,
  error: null,
  config: { ...defaultConfig },

  fetchTasks: async () => {
    try {
      set({ loading: true });
      const tasks = await api.simulations.list();
      set({ tasks, loading: false });
    } catch (e: any) {
      set({ error: e.message, loading: false });
    }
  },

  createTask: async (config?) => {
    try {
      set({ loading: true });
      const task = await api.simulations.create(config || get().config);
      set(s => ({ tasks: [...s.tasks, task], currentTaskId: task.id, loading: false }));
      return task;
    } catch (e: any) {
      set({ error: e.message, loading: false });
      return null;
    }
  },

  startTask: async (id) => {
    try {
      const task = await api.simulations.start(id);
      set(s => ({ tasks: s.tasks.map(t => t.id === id ? task : t) }));
    } catch (e: any) {
      set({ error: e.message });
    }
  },

  pauseTask: async (id) => {
    try {
      const task = await api.simulations.pause(id);
      set(s => ({ tasks: s.tasks.map(t => t.id === id ? task : t) }));
    } catch (e: any) {
      set({ error: e.message });
    }
  },

  resumeTask: async (id) => {
    try {
      const task = await api.simulations.resume(id);
      set(s => ({ tasks: s.tasks.map(t => t.id === id ? task : t) }));
    } catch (e: any) {
      set({ error: e.message });
    }
  },

  stopTask: async (id) => {
    try {
      const task = await api.simulations.stop(id);
      set(s => ({ tasks: s.tasks.map(t => t.id === id ? task : t) }));
    } catch (e: any) {
      set({ error: e.message });
    }
  },

  deleteTask: async (id) => {
    try {
      await api.simulations.delete(id);
      set(s => ({ tasks: s.tasks.filter(t => t.id !== id), currentTaskId: s.currentTaskId === id ? null : s.currentTaskId }));
    } catch (e: any) {
      set({ error: e.message });
    }
  },

  pollProgress: async (id) => {
    try {
      const data = await api.simulations.progress(id);
      set(s => ({
        tasks: s.tasks.map(t =>
          t.id === id ? { ...t, progress: data.progress, status: data.status as SimulationStatus, currentStep: data.currentStep, totalSteps: data.totalSteps } : t
        ),
      }));
    } catch (e: any) {
      /* ignore poll errors */
    }
  },

  fetchResults: async (id) => {
    try {
      set({ loading: true });
      const result = await api.simulations.results(id);
      set({
        flowResult: result.flowFields[result.flowFields.length - 1] || null,
        sedimentResult: result.sedimentFields[result.sedimentFields.length - 1] || null,
        timeSeriesData: result.timeSeries,
        summary: result.summary,
        loading: false,
      });
    } catch (e: any) {
      set({ error: e.message, loading: false });
    }
  },

  fetchConvergence: async (id) => {
    try {
      const data = await api.simulations.convergence(id);
      set(s => ({ convergenceData: [...s.convergenceData, ...data] }));
    } catch (e: any) {
      /* ignore */
    }
  },

  setCurrentTask: (id) => set({ currentTaskId: id }),

  setConfig: (config) => set({ config }),
  updateConfig: (partial) => set(s => ({ config: { ...s.config, ...partial } })),
  updateTerrain: (partial) => set(s => ({ config: { ...s.config, terrain: { ...s.config.terrain, ...partial } } })),
  updateHydroSediment: (partial) => set(s => ({ config: { ...s.config, hydroSediment: { ...s.config.hydroSediment, ...partial } } })),
  updateBoundary: (partial) => set(s => ({ config: { ...s.config, boundary: { ...s.config.boundary, ...partial } } })),
  updateComputation: (partial) => set(s => ({ config: { ...s.config, computation: { ...s.config.computation, ...partial } } })),
  setWorkMode: (mode) => set(s => {
    const updates: Partial<SimulationConfig> = { workMode: mode };
    if (mode === 'flood') {
      updates.computation = { ...s.config.computation, timeStep: 0.5, totalDuration: 28800 };
    } else if (mode === 'flood_release') {
      updates.computation = { ...s.config.computation, timeStep: 0.2, totalDuration: 43200 };
    } else {
      updates.computation = { ...s.config.computation, timeStep: 1.0, totalDuration: 14400 };
    }
    return { config: { ...s.config, ...updates } };
  }),
}));
