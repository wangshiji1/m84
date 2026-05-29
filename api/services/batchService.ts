import { randomUUID } from 'crypto';
import type { BatchTask, SimulationConfig, SimulationStatus } from '../../shared/types.js';
import * as simService from './simulationService.js';

const MAX_CONCURRENT = 2;

const batchTasks = new Map<string, BatchTask>();
const batchIntervals = new Map<string, NodeJS.Timeout>();

export function createBatch(name: string, configs: SimulationConfig[]): BatchTask {
  const id = randomUUID();
  const simulationIds: string[] = [];
  for (const config of configs) {
    const task = simService.createTask(config);
    simulationIds.push(task.id);
  }
  const batch: BatchTask = {
    id,
    name,
    configs,
    simulationIds,
    status: 'pending',
    progress: 0,
    createdAt: new Date().toISOString(),
  };
  batchTasks.set(id, batch);
  return batch;
}

export function getBatch(id: string): BatchTask | undefined {
  return batchTasks.get(id);
}

export function startBatch(id: string): BatchTask | null {
  const batch = batchTasks.get(id);
  if (!batch || (batch.status !== 'pending' && batch.status !== 'paused')) return null;

  batch.status = 'running';

  let nextIndex = 0;
  for (let i = 0; i < batch.simulationIds.length; i++) {
    const task = simService.getTask(batch.simulationIds[i]);
    if (task && (task.status === 'completed' || task.status === 'failed')) {
      nextIndex = i + 1;
    } else {
      break;
    }
  }

  const activeSet = new Set<string>();

  function scheduleNext(): void {
    const currentBatch = batchTasks.get(id);
    if (!currentBatch || currentBatch.status !== 'running') return;

    while (activeSet.size < MAX_CONCURRENT && nextIndex < currentBatch.simulationIds.length) {
      const simId = currentBatch.simulationIds[nextIndex];
      const task = simService.getTask(simId);
      if (task && (task.status === 'pending' || task.status === 'paused')) {
        simService.startTask(simId);
        activeSet.add(simId);
      }
      nextIndex++;
    }
  }

  scheduleNext();

  const interval = setInterval(() => {
    const currentBatch = batchTasks.get(id);
    if (!currentBatch || currentBatch.status !== 'running') {
      clearInterval(interval);
      batchIntervals.delete(id);
      return;
    }

    const toRemove: string[] = [];
    for (const simId of activeSet) {
      const task = simService.getTask(simId);
      if (!task || task.status === 'completed' || task.status === 'failed') {
        toRemove.push(simId);
      }
    }
    for (const simId of toRemove) {
      activeSet.delete(simId);
    }

    if (activeSet.size < MAX_CONCURRENT) {
      scheduleNext();
    }

    const allDone = currentBatch.simulationIds.every(simId => {
      const task = simService.getTask(simId);
      return task && (task.status === 'completed' || task.status === 'failed');
    });

    if (allDone || (nextIndex >= currentBatch.simulationIds.length && activeSet.size === 0)) {
      const anyFailed = currentBatch.simulationIds.some(simId => {
        const task = simService.getTask(simId);
        return task?.status === 'failed';
      });
      currentBatch.status = anyFailed ? 'failed' : 'completed';
      currentBatch.progress = 1.0;
      clearInterval(interval);
      batchIntervals.delete(id);
    }
  }, 200);

  batchIntervals.set(id, interval);
  return batch;
}

export function getBatchProgress(id: string): { progress: number; status: SimulationStatus; details: { id: string; name: string; status: SimulationStatus; progress: number; errorMessage?: string }[] } | null {
  const batch = batchTasks.get(id);
  if (!batch) return null;

  let completed = 0;
  let failed = 0;
  const details = batch.simulationIds.map(simId => {
    const task = simService.getTask(simId);
    const status = task?.status || 'pending';
    const progress = task?.progress || 0;
    if (status === 'completed') completed++;
    if (status === 'failed') { failed++; completed++; }
    return { id: simId, name: task?.config.name || '', status, progress, errorMessage: task?.errorMessage };
  });

  const progress = batch.simulationIds.length > 0 ? completed / batch.simulationIds.length : 0;
  let status: SimulationStatus = 'running';
  if (completed === batch.simulationIds.length && failed > 0) status = 'failed';
  else if (completed === batch.simulationIds.length) status = 'completed';

  batch.progress = progress;
  batch.status = status;

  return { progress, status, details };
}

export function stopBatch(id: string): BatchTask | null {
  const batch = batchTasks.get(id);
  if (!batch) return null;
  const iv = batchIntervals.get(id);
  if (iv) {
    clearInterval(iv);
    batchIntervals.delete(id);
  }
  for (const simId of batch.simulationIds) {
    const task = simService.getTask(simId);
    if (task && (task.status === 'running' || task.status === 'pending')) {
      simService.stopTask(simId);
    }
  }
  batch.status = 'failed';
  batch.progress = 0;
  return batch;
}
