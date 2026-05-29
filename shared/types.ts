export interface TimeSeriesPoint {
  time: number;
  value: number;
}

export interface CrossSection {
  id: string;
  position: number;
  elevations: number[];
}

export interface TerrainConfig {
  gridRows: number;
  gridCols: number;
  cellSize: number;
  elevationData: number[][];
  crossSections: CrossSection[];
}

export interface SizeDistribution {
  diameters: number[];
  percentages: number[];
}

export interface HydroSedimentConfig {
  inflowHydrograph: TimeSeriesPoint[];
  sedimentConcentration: TimeSeriesPoint[];
  sedimentSizeDistribution: SizeDistribution;
  waterTemperature: number;
}

export interface BoundaryCondition {
  upstreamType: "water_level" | "discharge";
  upstreamValue: TimeSeriesPoint[];
  downstreamType: "water_level" | "discharge" | "rating_curve";
  downstreamValue: TimeSeriesPoint[];
  sedimentBoundary: {
    upstream: TimeSeriesPoint[];
    downstream: TimeSeriesPoint[];
  };
}

export interface ComputationConfig {
  timeStep: number;
  totalDuration: number;
  convergenceTolerance: number;
  maxIterations: number;
  parallelThreads: number;
}

export type WorkMode = "normal" | "flood" | "flood_release";

export interface RiskArea {
  i: number;
  j: number;
  riskLevel: "low" | "medium" | "high";
  riskType: "erosion" | "deposition" | "velocity";
  value: number;
}

export interface RiskAssessment {
  overallRisk: "safe" | "caution" | "danger";
  highRiskAreas: RiskArea[];
  mediumRiskAreas: RiskArea[];
  lowRiskAreas: RiskArea[];
  maxErosion: number;
  maxDeposition: number;
  maxVelocityZone: { i: number; j: number; value: number };
}

export interface SimulationTemplate {
  id: string;
  name: string;
  description: string;
  category: "river" | "flood" | "reservoir" | "custom";
  config: Partial<SimulationConfig>;
  createdAt: string;
  isBuiltIn?: boolean;
}

export interface SimulationConfig {
  name: string;
  workMode: WorkMode;
  terrain: TerrainConfig;
  hydroSediment: HydroSedimentConfig;
  boundary: BoundaryCondition;
  computation: ComputationConfig;
}

export type SimulationStatus =
  | "pending"
  | "running"
  | "paused"
  | "completed"
  | "failed";

export interface SimulationTask {
  id: string;
  config: SimulationConfig;
  status: SimulationStatus;
  progress: number;
  startTime?: string;
  endTime?: string;
  currentStep: number;
  totalSteps: number;
  errorMessage?: string;
}

export interface ConvergenceData {
  time: number;
  massResidual: number;
  momentumResidual: number;
  sedimentResidual: number;
}

export interface FlowFieldResult {
  time: number;
  velocityU: number[][];
  velocityV: number[][];
  waterDepth: number[][];
  waterLevel: number[][];
}

export interface SedimentResult {
  time: number;
  suspendedConcentration: number[][];
  bedLoadTransport: number[][];
  bedElevationChange: number[][];
}

export interface TimeSeriesResult {
  sectionId: string;
  time: number[];
  waterLevel: number[];
  velocity: number[];
  sedimentConcentration: number[];
}

export interface SimulationSummary {
  maxVelocity: number;
  maxWaterLevel: number;
  maxConcentration: number;
  totalSedimentTransport: number;
  bedChangeRange: [number, number];
}

export interface SimulationResult {
  taskId: string;
  flowFields: FlowFieldResult[];
  sedimentFields: SedimentResult[];
  timeSeries: TimeSeriesResult[];
  summary: SimulationSummary;
}

export interface BatchTask {
  id: string;
  name: string;
  configs: SimulationConfig[];
  simulationIds: string[];
  status: SimulationStatus;
  progress: number;
  createdAt: string;
}

export interface ReportConfig {
  taskId: string;
  title: string;
  sections: string[];
  includeCharts: boolean;
  includeSummary: boolean;
}

export interface Report {
  id: string;
  config: ReportConfig;
  htmlContent: string;
  createdAt: string;
  taskId: string;
}

export interface WorkModePreset {
  mode: WorkMode;
  label: string;
  description: string;
  defaultConfig: Partial<SimulationConfig>;
}

export const WORK_MODE_PRESETS: Record<WorkMode, WorkModePreset> = {
  normal: {
    mode: "normal",
    label: "常规工况",
    description: "适用于日常河道水沙运动模拟，流量适中，精度要求均衡",
    defaultConfig: {
      computation: { timeStep: 1.0, totalDuration: 14400, convergenceTolerance: 1e-6, maxIterations: 100, parallelThreads: 4 },
    },
  },
  flood: {
    mode: "flood",
    label: "汛期工况",
    description: "适用于洪水期大流量高含沙量模拟，高精度时间步",
    defaultConfig: {
      computation: { timeStep: 0.5, totalDuration: 28800, convergenceTolerance: 1e-7, maxIterations: 150, parallelThreads: 8 },
    },
  },
  flood_release: {
    mode: "flood_release",
    label: "泄洪工况",
    description: "适用于水库泄洪等极端工况，瞬变流模拟，强稳定性要求",
    defaultConfig: {
      computation: { timeStep: 0.2, totalDuration: 43200, convergenceTolerance: 1e-7, maxIterations: 200, parallelThreads: 8 },
    },
  },
};

export const DEFAULT_TEMPLATES: SimulationTemplate[] = [
  {
    id: "built-in-1",
    name: "弯曲河道",
    description: "典型弯曲河段，含天然河槽断面形态",
    category: "river",
    config: { terrain: { gridRows: 30, gridCols: 60, cellSize: 50 } as any } as Partial<SimulationConfig>,
    createdAt: new Date().toISOString(),
    isBuiltIn: true,
  },
  {
    id: "built-in-2",
    name: "冲积平原",
    description: "宽浅型冲积河道，床沙级配较细",
    category: "river",
    config: {
      terrain: { gridRows: 40, gridCols: 80, cellSize: 40 } as any,
      hydroSediment: { sedimentSizeDistribution: { diameters: [0.001, 0.01, 0.05, 0.1], percentages: [20, 40, 30, 10] } } as any,
    } as Partial<SimulationConfig>,
    createdAt: new Date().toISOString(),
    isBuiltIn: true,
  },
  {
    id: "built-in-3",
    name: "20年一遇洪水",
    description: "汛期典型洪水过程，含沙量较高",
    category: "flood",
    config: {
      workMode: "flood",
      hydroSediment: {
        inflowHydrograph: [{ time: 0, value: 800 }, { time: 3600, value: 2000 }, { time: 10800, value: 3500 }, { time: 21600, value: 1500 }, { time: 28800, value: 800 }],
        sedimentConcentration: [{ time: 0, value: 0.8 }, { time: 3600, value: 3.0 }, { time: 10800, value: 5.0 }, { time: 28800, value: 0.8 }],
      } as any,
    } as Partial<SimulationConfig>,
    createdAt: new Date().toISOString(),
    isBuiltIn: true,
  },
  {
    id: "built-in-4",
    name: "水库泄洪",
    description: "高流速大流量泄洪工况",
    category: "flood",
    config: {
      workMode: "flood_release",
      hydroSediment: {
        inflowHydrograph: [{ time: 0, value: 300 }, { time: 1800, value: 5000 }, { time: 10800, value: 5000 }, { time: 43200, value: 500 }],
        sedimentConcentration: [{ time: 0, value: 0.1 }, { time: 1800, value: 8.0 }, { time: 43200, value: 0.5 }],
      } as any,
    } as Partial<SimulationConfig>,
    createdAt: new Date().toISOString(),
    isBuiltIn: true,
  },
];
