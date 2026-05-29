## 1. 架构设计

```mermaid
flowchart TB
    subgraph "前端层"
        "A1[React SPA]"
        "A2[Zustand 状态管理]"
        "A3[Canvas 可视化引擎]"
    end
    subgraph "后端层"
        "B1[Express API 服务]"
        "B2[仿真计算引擎]"
        "B3[并行任务调度器]"
        "B4[报告生成模块]"
    end
    subgraph "数据层"
        "C1[文件系统存储]"
        "C2[JSON 配置存储]"
    end
    "A1" --> "A2"
    "A1" --> "A3"
    "A1" -->|"HTTP/WebSocket"| "B1"
    "B1" --> "B2"
    "B1" --> "B3"
    "B1" --> "B4"
    "B2" --> "C1"
    "B2" --> "C2"
    "B3" --> "C1"
    "B4" --> "C1"
```

## 2. 技术说明

- **前端**：React@18 + Tailwind CSS@3 + Vite
- **项目初始化工具**：vite-init
- **后端**：Express@4 + TypeScript (ESM)
- **数据库**：文件系统存储 + JSON配置文件（无需数据库服务）
- **可视化**：HTML5 Canvas 2D 自定义渲染引擎（流场矢量图、云图、等值线图）
- **并行计算**：基于 Worker Threads 的多线程并行求解
- **报告生成**：服务端 HTML→PDF 生成

## 3. 路由定义

| 路由 | 用途 |
|------|------|
| `/` | 仿真配置页 - 参数输入与工况选择 |
| `/monitor` | 仿真监控页 - 实时计算状态与收敛监控 |
| `/visualization` | 结果可视化页 - 流场图、泥沙分布云图 |
| `/batch` | 批量仿真页 - 多方案配置与运行管理 |
| `/report` | 报告中心页 - 报告生成与导出 |

## 4. API定义

### 4.1 仿真配置相关

```typescript
interface TerrainConfig {
  gridRows: number;
  gridCols: number;
  cellSize: number;
  elevationData: number[][];
  crossSections: CrossSection[];
}

interface CrossSection {
  id: string;
  position: number;
  elevations: number[];
}

interface HydroSedimentConfig {
  inflowHydrograph: TimeSeriesPoint[];
  sedimentConcentration: TimeSeriesPoint[];
  sedimentSizeDistribution: SizeDistribution;
  waterTemperature: number;
}

interface TimeSeriesPoint {
  time: number;
  value: number;
}

interface SizeDistribution {
  diameters: number[];
  percentages: number[];
}

interface BoundaryCondition {
  upstreamType: "water_level" | "discharge";
  upstreamValue: TimeSeriesPoint[];
  downstreamType: "water_level" | "discharge" | "rating_curve";
  downstreamValue: TimeSeriesPoint[];
  sedimentBoundary: {
    upstream: TimeSeriesPoint[];
    downstream: TimeSeriesPoint[];
  };
}

interface ComputationConfig {
  timeStep: number;
  totalDuration: number;
  convergenceTolerance: number;
  maxIterations: number;
  parallelThreads: number;
}

type WorkMode = "normal" | "flood";

interface SimulationConfig {
  name: string;
  workMode: WorkMode;
  terrain: TerrainConfig;
  hydroSediment: HydroSedimentConfig;
  boundary: BoundaryCondition;
  computation: ComputationConfig;
}
```

### 4.2 仿真控制相关

```typescript
interface SimulationTask {
  id: string;
  config: SimulationConfig;
  status: "pending" | "running" | "paused" | "completed" | "failed";
  progress: number;
  startTime?: string;
  endTime?: string;
  currentStep: number;
  totalSteps: number;
}

interface ConvergenceData {
  time: number;
  massResidual: number;
  momentumResidual: number;
  sedimentResidual: number;
}
```

### 4.3 仿真结果相关

```typescript
interface FlowFieldResult {
  time: number;
  velocityU: number[][];
  velocityV: number[][];
  waterDepth: number[][];
  waterLevel: number[][];
}

interface SedimentResult {
  time: number;
  suspendedConcentration: number[][];
  bedLoadTransport: number[][];
  bedElevationChange: number[][];
}

interface TimeSeriesResult {
  sectionId: string;
  time: number[];
  waterLevel: number[];
  velocity: number[];
  sedimentConcentration: number[];
}

interface SimulationResult {
  taskId: string;
  flowFields: FlowFieldResult[];
  sedimentFields: SedimentResult[];
  timeSeries: TimeSeriesResult[];
  summary: SimulationSummary;
}

interface SimulationSummary {
  maxVelocity: number;
  maxWaterLevel: number;
  maxConcentration: number;
  totalSedimentTransport: number;
  bedChangeRange: [number, number];
}
```

### 4.4 API端点

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/simulations` | 创建仿真任务 |
| GET | `/api/simulations` | 获取仿真任务列表 |
| GET | `/api/simulations/:id` | 获取仿真任务详情 |
| POST | `/api/simulations/:id/start` | 启动仿真 |
| POST | `/api/simulations/:id/pause` | 暂停仿真 |
| POST | `/api/simulations/:id/resume` | 恢复仿真 |
| POST | `/api/simulations/:id/stop` | 停止仿真 |
| GET | `/api/simulations/:id/progress` | 获取仿真进度 |
| GET | `/api/simulations/:id/convergence` | 获取收敛数据 |
| GET | `/api/simulations/:id/results` | 获取仿真结果 |
| GET | `/api/simulations/:id/results/flow` | 获取流场数据 |
| GET | `/api/simulations/:id/results/sediment` | 获取泥沙数据 |
| GET | `/api/simulations/:id/results/timeseries` | 获取时间序列 |
| POST | `/api/batch` | 创建批量仿真 |
| GET | `/api/batch/:id` | 获取批量仿真状态 |
| POST | `/api/batch/:id/start` | 启动批量仿真 |
| POST | `/api/reports/generate` | 生成报告 |
| GET | `/api/reports/:id` | 获取报告 |
| GET | `/api/reports/:id/download` | 下载报告 |

## 5. 服务端架构图

```mermaid
flowchart TB
    "A[Express Router]" --> "B[SimulationController]"
    "A" --> "C[BatchController]"
    "A" --> "D[ReportController]"
    "B" --> "E[SimulationService]"
    "C" --> "F[BatchService]"
    "D" --> "G[ReportService]"
    "E" --> "H[SolverEngine]"
    "E" --> "I[WorkerPool]"
    "F" --> "E"
    "G" --> "J[TemplateEngine]"
    "H" --> "K[ShallowWaterSolver]"
    "H" --> "L[SedimentTransportSolver]"
    "H" --> "M[CouplingModule]"
    "I" --> "K"
    "I" --> "L"
```

## 6. 数值模型说明

### 6.1 水流模型 - 二维浅水方程

采用二维浅水方程（Saint-Venant方程）描述河道水流运动：

- **连续性方程**：∂h/∂t + ∂(hu)/∂x + ∂(hv)/∂y = 0
- **x方向动量方程**：∂(hu)/∂t + ∂(hu²+gh²/2)/∂x + ∂(huv)/∂y = -gh∂z_b/∂x - τ_bx/ρ
- **y方向动量方程**：∂(hv)/∂t + ∂(huv)/∂x + ∂(hv²+gh²/2)/∂y = -gh∂z_b/∂y - τ_by/ρ

离散方法：有限体积法，Roe格式近似Riemann求解器

### 6.2 泥沙模型 - 悬移质输移方程

- **悬移质输移方程**：∂(hC)/∂t + ∂(huC)/∂x + ∂(hvC)/∂y = ∂/∂x(D_x h ∂C/∂x) + ∂/∂y(D_y h ∂C/∂y) + E - D_s
- **源汇项**：E - D_s = ω_s(C_* - C)，其中ω_s为沉速，C_*为挟沙力
- **推移质**：采用Meyer-Peter Müller公式计算推移质输沙率
- **河床变形**：ρ'(1-p)∂z_b/∂t + ∂q_bx/∂x + ∂q_by/∂y + (E-D_s) = 0

### 6.3 耦合策略

- 分步耦合：每时间步先求解水流方程，再求解泥沙方程
- 水沙反馈：床面变形影响水深，挟沙力依赖于当地水力条件
- 并行策略：基于区域分解的OpenMP-style多线程并行
