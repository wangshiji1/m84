import type {
  SimulationConfig,
  WorkMode,
  FlowFieldResult,
  SedimentResult,
  ConvergenceData,
  TimeSeriesResult,
  SimulationSummary,
} from '../../shared/types.js';
import {
  createInitialState,
  computeTimeStep,
  stepShallowWater,
  extractFlowField,
  applyBoundaryConditions,
} from './shallowWater.js';
import {
  createSedimentState,
  stepSediment,
  extractSedimentResult,
  computeSedimentCFL,
  checkNaN,
} from './sedimentTransport.js';

export interface CouplingEngine {
  step(): void;
  getTime(): number;
  getFlowField(): FlowFieldResult;
  getSedimentResult(): SedimentResult;
  getConvergence(): ConvergenceData;
  isFinished(): boolean;
  getProgress(): number;
  getTimeSeries(): TimeSeriesResult[];
  getSummary(): SimulationSummary;
  getCurrentStep(): number;
  getTotalSteps(): number;
  getLastError(): string | null;
  getDivergenceCount(): number;
}

const WORK_MODE_PRESETS: Record<WorkMode, { dtScale: number; outputInterval: number }> = {
  normal: { dtScale: 1.0, outputInterval: 600 },
  flood: { dtScale: 0.5, outputInterval: 300 },
  flood_release: { dtScale: 0.25, outputInterval: 120 },
};

export function createCouplingEngine(config: SimulationConfig): CouplingEngine {
  const waterState = createInitialState(config.terrain, config.boundary);
  const sedState = createSedimentState(
    config.terrain.gridRows,
    config.terrain.gridCols,
    config.terrain.cellSize,
    waterState.z,
    config.hydroSediment
  );

  const preset = WORK_MODE_PRESETS[config.workMode];
  let currentTime = 0;
  let currentStep = 0;
  let lastOutputTime = -Infinity;
  const outputInterval = preset.outputInterval;
  let dtReductionFactor = 1.0;
  let divergenceCount = 0;
  let lastError: string | null = null;
  let consecutiveSmallDt = 0;

  const totalDuration = config.computation.totalDuration;
  const totalSteps = Math.ceil(totalDuration / (config.computation.timeStep * preset.dtScale));

  const flowResults: FlowFieldResult[] = [];
  const sedResults: SedimentResult[] = [];
  const convergenceData: ConvergenceData[] = [];

  const crossSectionIds = config.terrain.crossSections.map(cs => cs.id);
  const timeSeriesMap: Map<string, { time: number[]; wl: number[]; vel: number[]; conc: number[] }> = new Map();
  for (const id of crossSectionIds) {
    timeSeriesMap.set(id, { time: [], wl: [], vel: [], conc: [] });
  }

  applyBoundaryConditions(waterState, config.boundary, 0);

  function recordOutput(): void {
    const flow = extractFlowField(waterState, currentTime);
    const sed = extractSedimentResult(sedState, currentTime);
    flowResults.push({ time: currentTime, ...flow });
    sedResults.push({ time: currentTime, ...sed });
    for (const cs of config.terrain.crossSections) {
      const rowIdx = Math.min(Math.floor(cs.position / config.terrain.cellSize), config.terrain.gridRows - 1);
      const col = Math.floor(config.terrain.gridCols / 2);
      const ts = timeSeriesMap.get(cs.id);
      if (ts) {
        ts.time.push(currentTime);
        ts.wl.push(flow.waterLevel[Math.max(0, rowIdx)][col]);
        ts.vel.push(Math.sqrt(flow.velocityU[Math.max(0, rowIdx)][col] ** 2 + flow.velocityV[Math.max(0, rowIdx)][col] ** 2));
        ts.conc.push(sed.suspendedConcentration[Math.max(0, rowIdx)][col]);
      }
    }
    lastOutputTime = currentTime;
  }

  function computeConvergence(): ConvergenceData {
    let massRes = 0;
    let momRes = 0;
    let sedRes = 0;
    let count = 0;
    for (let i = 1; i < waterState.rows - 1; i++) {
      for (let j = 1; j < waterState.cols - 1; j++) {
        massRes += Math.abs(waterState.h[i][j]);
        momRes += Math.sqrt(waterState.hu[i][j] ** 2 + waterState.hv[i][j] ** 2);
        sedRes += Math.abs(sedState.C[i][j]);
        count++;
      }
    }
    if (count > 0) {
      massRes /= count;
      momRes /= count;
      sedRes /= count;
    }
    return { time: currentTime, massResidual: massRes, momentumResidual: momRes, sedimentResidual: sedRes };
  }

  function checkWaterNaN(): boolean {
    for (let i = 0; i < Math.min(waterState.rows, 5); i++) {
      for (let j = 0; j < Math.min(waterState.cols, 5); j++) {
        if (!isFinite(waterState.h[i][j]) || !isFinite(waterState.hu[i][j])) return true;
      }
    }
    return false;
  }

  function detectDivergence(): boolean {
    let maxH = 0;
    let maxC = 0;
    for (let i = 0; i < waterState.rows; i++) {
      for (let j = 0; j < waterState.cols; j++) {
        maxH = Math.max(maxH, Math.abs(waterState.h[i][j]));
        maxC = Math.max(maxC, Math.abs(sedState.C[i][j]));
      }
    }
    return maxH > 1e6 || maxC > 1e4 || checkWaterNaN() || checkNaN(sedState);
  }

  function saveState(): { h: number[][]; hu: number[][]; hv: number[][]; C: number[][]; z: number[][] } {
    return {
      h: waterState.h.map(r => [...r]),
      hu: waterState.hu.map(r => [...r]),
      hv: waterState.hv.map(r => [...r]),
      C: sedState.C.map(r => [...r]),
      z: waterState.z.map(r => [...r]),
    };
  }

  function restoreState(snapshot: { h: number[][]; hu: number[][]; hv: number[][]; C: number[][]; z: number[][] }): void {
    for (let i = 0; i < waterState.rows; i++) {
      for (let j = 0; j < waterState.cols; j++) {
        waterState.h[i][j] = snapshot.h[i][j];
        waterState.hu[i][j] = snapshot.hu[i][j];
        waterState.hv[i][j] = snapshot.hv[i][j];
        waterState.z[i][j] = snapshot.z[i][j];
        sedState.C[i][j] = snapshot.C[i][j];
        sedState.z[i][j] = snapshot.z[i][j];
      }
    }
  }

  return {
    step(): void {
      if (currentTime >= totalDuration) return;

      const snapshot = saveState();

      const waterCfl = computeTimeStep(waterState);
      const sedCfl = computeSedimentCFL(
        sedState,
        waterState.h.map(r => r.map(v => Math.max(v, 0))),
        waterState.hu.map((r, i) => r.map((v, j) => waterState.h[i][j] > 1e-6 ? v / waterState.h[i][j] : 0)),
        waterState.hv.map((r, i) => r.map((v, j) => waterState.h[i][j] > 1e-6 ? v / waterState.h[i][j] : 0)),
      );
      const baseDt = config.computation.timeStep * preset.dtScale;
      const dt = Math.min(baseDt, waterCfl, sedCfl, totalDuration - currentTime) * dtReductionFactor;
      const safeDt = Math.max(dt, 1e-6);

      try {
        stepShallowWater(waterState, safeDt, config.boundary, currentTime);

        const flow = extractFlowField(waterState, currentTime + safeDt);
        stepSediment(sedState, flow.waterDepth, flow.velocityU, flow.velocityV, safeDt, config.boundary, config.hydroSediment, currentTime);

        for (let i = 0; i < waterState.rows; i++) {
          for (let j = 0; j < waterState.cols; j++) {
            waterState.z[i][j] = sedState.z[i][j];
          }
        }

        if (detectDivergence()) {
          divergenceCount++;
          restoreState(snapshot);
          dtReductionFactor = Math.max(dtReductionFactor * 0.5, 0.01);
          lastError = `发散检测: 时间=${currentTime.toFixed(1)}s, dt缩减至${(safeDt * dtReductionFactor).toExponential(2)}s`;
          consecutiveSmallDt++;
          if (consecutiveSmallDt > 50) {
            dtReductionFactor = Math.min(dtReductionFactor * 2, 1.0);
            consecutiveSmallDt = 0;
          }
          return;
        }

        dtReductionFactor = Math.min(dtReductionFactor * 1.1, 1.0);
        consecutiveSmallDt = 0;
        lastError = null;

        currentTime += safeDt;
        currentStep++;

        const conv = computeConvergence();
        convergenceData.push(conv);

        if (currentTime - lastOutputTime >= outputInterval || currentTime >= totalDuration) {
          recordOutput();
        }
      } catch (err: any) {
        divergenceCount++;
        restoreState(snapshot);
        dtReductionFactor = Math.max(dtReductionFactor * 0.5, 0.01);
        lastError = `计算异常: ${err.message || 'unknown'}`;
      }
    },
    getTime(): number {
      return currentTime;
    },
    getFlowField(): FlowFieldResult {
      return { time: currentTime, ...extractFlowField(waterState, currentTime) };
    },
    getSedimentResult(): SedimentResult {
      return { time: currentTime, ...extractSedimentResult(sedState, currentTime) };
    },
    getConvergence(): ConvergenceData {
      return computeConvergence();
    },
    isFinished(): boolean {
      return currentTime >= totalDuration;
    },
    getProgress(): number {
      return Math.min(currentTime / totalDuration, 1.0);
    },
    getTimeSeries(): TimeSeriesResult[] {
      const results: TimeSeriesResult[] = [];
      for (const cs of config.terrain.crossSections) {
        const ts = timeSeriesMap.get(cs.id);
        if (ts && ts.time.length > 0) {
          results.push({
            sectionId: cs.id,
            time: [...ts.time],
            waterLevel: [...ts.wl],
            velocity: [...ts.vel],
            sedimentConcentration: [...ts.conc],
          });
        }
      }
      return results;
    },
    getSummary(): SimulationSummary {
      let maxVel = 0;
      let maxWl = -Infinity;
      let maxConc = 0;
      let totalSed = 0;
      let minBedChange = Infinity;
      let maxBedChange = -Infinity;
      for (let i = 0; i < waterState.rows; i++) {
        for (let j = 0; j < waterState.cols; j++) {
          const hi = Math.max(waterState.h[i][j], 0);
          if (hi > 1e-6) {
            const u = waterState.hu[i][j] / hi;
            const v = waterState.hv[i][j] / hi;
            maxVel = Math.max(maxVel, Math.sqrt(u * u + v * v));
          }
          maxWl = Math.max(maxWl, hi + waterState.z[i][j]);
          maxConc = Math.max(maxConc, sedState.C[i][j]);
          totalSed += sedState.C[i][j] * hi * config.terrain.cellSize * config.terrain.cellSize;
          const bc = sedState.bedChange[i][j];
          minBedChange = Math.min(minBedChange, bc);
          maxBedChange = Math.max(maxBedChange, bc);
        }
      }
      return {
        maxVelocity: maxVel,
        maxWaterLevel: maxWl === -Infinity ? 0 : maxWl,
        maxConcentration: maxConc,
        totalSedimentTransport: totalSed,
        bedChangeRange: [minBedChange === Infinity ? 0 : minBedChange, maxBedChange === -Infinity ? 0 : maxBedChange],
      };
    },
    getCurrentStep(): number {
      return currentStep;
    },
    getTotalSteps(): number {
      return totalSteps;
    },
    getLastError(): string | null {
      return lastError;
    },
    getDivergenceCount(): number {
      return divergenceCount;
    },
  };
}
