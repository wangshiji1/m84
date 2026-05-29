import { randomUUID } from 'crypto';
import type {
  SimulationConfig,
  SimulationTask,
  SimulationStatus,
  ConvergenceData,
  FlowFieldResult,
  SedimentResult,
  TimeSeriesResult,
  SimulationResult,
  SimulationSummary,
} from '../../shared/types.js';
import { createCouplingEngine, type CouplingEngine } from '../solver/index.js';

const tasks = new Map<string, SimulationTask>();
const engines = new Map<string, CouplingEngine>();
const intervals = new Map<string, NodeJS.Timeout>();
const cachedResults = new Map<string, SimulationResult>();
const MAX_CONSECUTIVE_ERRORS = 20;

function generateDefaultTerrain(): SimulationConfig['terrain'] {
  const rows = 30;
  const cols = 60;
  const cellSize = 50;
  const elevationData: number[][] = [];
  for (let i = 0; i < rows; i++) {
    elevationData[i] = [];
    for (let j = 0; j < cols; j++) {
      const base = 100 - (j / cols) * 5;
      const channel = Math.exp(-((i - rows / 2) ** 2) / 20);
      elevationData[i][j] = base - 3 * channel + (Math.random() - 0.5) * 0.2;
    }
  }
  return {
    gridRows: rows,
    gridCols: cols,
    cellSize,
    elevationData,
    crossSections: [
      { id: 'cs-1', position: 10 * cellSize, elevations: [] },
      { id: 'cs-2', position: 30 * cellSize, elevations: [] },
      { id: 'cs-3', position: 50 * cellSize, elevations: [] },
    ],
  };
}

export function createTask(config?: Partial<SimulationConfig>): SimulationTask {
  const id = randomUUID();
  const fullConfig: SimulationConfig = {
    name: config?.name || '未命名方案',
    workMode: config?.workMode || 'normal',
    terrain: config?.terrain || generateDefaultTerrain(),
    hydroSediment: config?.hydroSediment || {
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
    boundary: config?.boundary || {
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
    computation: config?.computation || {
      timeStep: 1.0,
      totalDuration: 14400,
      convergenceTolerance: 1e-6,
      maxIterations: 100,
      parallelThreads: 4,
    },
  };

  const task: SimulationTask = {
    id,
    config: fullConfig,
    status: 'pending',
    progress: 0,
    currentStep: 0,
    totalSteps: Math.ceil(fullConfig.computation.totalDuration / fullConfig.computation.timeStep),
  };
  tasks.set(id, task);
  return task;
}

function cacheResult(id: string): void {
  const engine = engines.get(id);
  if (!engine) return;
  const result: SimulationResult = {
    taskId: id,
    flowFields: [engine.getFlowField()],
    sedimentFields: [engine.getSedimentResult()],
    timeSeries: engine.getTimeSeries(),
    summary: engine.getSummary(),
  };
  cachedResults.set(id, result);
}

export function getTask(id: string): SimulationTask | undefined {
  return tasks.get(id);
}

export function getAllTasks(): SimulationTask[] {
  return Array.from(tasks.values());
}

export function startTask(id: string): SimulationTask | null {
  const task = tasks.get(id);
  if (!task || (task.status !== 'pending' && task.status !== 'paused')) return null;

  if (task.status === 'pending') {
    const engine = createCouplingEngine(task.config);
    engines.set(id, engine);
  }

  task.status = 'running';
  task.startTime = task.startTime || new Date().toISOString();
  task.errorMessage = undefined;

  let consecutiveErrors = 0;
  const stepsPerTick = Math.max(1, Math.floor(task.config.computation.timeStep * 5));
  const interval = setInterval(() => {
    const eng = engines.get(id);
    const t = tasks.get(id);
    if (!eng || !t || t.status !== 'running') {
      clearInterval(interval);
      intervals.delete(id);
      return;
    }
    try {
      let finished = false;
      for (let s = 0; s < stepsPerTick; s++) {
        if (eng.isFinished()) { finished = true; break; }
        eng.step();
      }
      t.currentStep = eng.getCurrentStep();
      t.progress = eng.getProgress();
      const engineError = eng.getLastError();
      if (engineError) {
        consecutiveErrors++;
        if (consecutiveErrors > MAX_CONSECUTIVE_ERRORS) {
          t.status = 'failed';
          t.endTime = new Date().toISOString();
          t.errorMessage = `计算发散: 连续${MAX_CONSECUTIVE_ERRORS}次步进异常，${engineError}`;
          clearInterval(interval);
          intervals.delete(id);
          return;
        }
      } else {
        consecutiveErrors = 0;
      }
      if (finished) {
        t.status = 'completed';
        t.endTime = new Date().toISOString();
        t.progress = 1.0;
        cacheResult(id);
        clearInterval(interval);
        intervals.delete(id);
      }
    } catch (err: any) {
      consecutiveErrors++;
      t.errorMessage = `步进异常: ${err.message || 'unknown'}`;
      if (consecutiveErrors > MAX_CONSECUTIVE_ERRORS) {
        t.status = 'failed';
        t.endTime = new Date().toISOString();
        t.errorMessage = `计算失败: 连续${MAX_CONSECUTIVE_ERRORS}次异常，${err.message || 'unknown'}`;
        clearInterval(interval);
        intervals.delete(id);
      }
    }
  }, 50);

  intervals.set(id, interval);
  return task;
}

export function pauseTask(id: string): SimulationTask | null {
  const task = tasks.get(id);
  if (!task || task.status !== 'running') return null;
  task.status = 'paused';
  task.errorMessage = undefined;
  const iv = intervals.get(id);
  if (iv) {
    clearInterval(iv);
    intervals.delete(id);
  }
  return task;
}

export function resumeTask(id: string): SimulationTask | null {
  const task = tasks.get(id);
  if (!task || task.status !== 'paused') return null;
  if (!engines.has(id)) {
    task.status = 'failed';
    task.errorMessage = '引擎状态丢失，无法恢复';
    return task;
  }
  return startTask(id);
}

export function stopTask(id: string): SimulationTask | null {
  const task = tasks.get(id);
  if (!task) return null;
  const iv = intervals.get(id);
  if (iv) {
    clearInterval(iv);
    intervals.delete(id);
  }
  if (task.status === 'running' || task.status === 'paused') {
    cacheResult(id);
  }
  engines.delete(id);
  task.status = 'failed';
  task.endTime = new Date().toISOString();
  task.errorMessage = task.errorMessage || '用户手动停止';
  return task;
}

export function getConvergence(id: string): ConvergenceData[] {
  const engine = engines.get(id);
  if (!engine) return [];
  const current = engine.getConvergence();
  return [current];
}

export function getFlowResult(id: string): FlowFieldResult | null {
  const engine = engines.get(id);
  if (engine) return engine.getFlowField();
  const cached = cachedResults.get(id);
  if (cached) return cached.flowFields[cached.flowFields.length - 1] || null;
  return null;
}

export function getSedimentResult(id: string): SedimentResult | null {
  const engine = engines.get(id);
  if (engine) return engine.getSedimentResult();
  const cached = cachedResults.get(id);
  if (cached) return cached.sedimentFields[cached.sedimentFields.length - 1] || null;
  return null;
}

export function getTimeSeries(id: string): TimeSeriesResult[] {
  const engine = engines.get(id);
  if (engine) return engine.getTimeSeries();
  const cached = cachedResults.get(id);
  if (cached) return cached.timeSeries;
  return [];
}

export function getFullResult(id: string): SimulationResult | null {
  const engine = engines.get(id);
  if (engine) {
    return {
      taskId: id,
      flowFields: [engine.getFlowField()],
      sedimentFields: [engine.getSedimentResult()],
      timeSeries: engine.getTimeSeries(),
      summary: engine.getSummary(),
    };
  }
  return cachedResults.get(id) || null;
}

export function getSummary(id: string): SimulationSummary | null {
  const engine = engines.get(id);
  if (engine) return engine.getSummary();
  const cached = cachedResults.get(id);
  if (cached) return cached.summary;
  return null;
}

export function getEngineInfo(id: string): { divergenceCount: number; lastError: string | null } | null {
  const engine = engines.get(id);
  if (!engine) return null;
  return { divergenceCount: engine.getDivergenceCount(), lastError: engine.getLastError() };
}

export function deleteTask(id: string): boolean {
  const iv = intervals.get(id);
  if (iv) {
    clearInterval(iv);
    intervals.delete(id);
  }
  engines.delete(id);
  cachedResults.delete(id);
  return tasks.delete(id);
}
