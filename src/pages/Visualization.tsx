import { useState, useEffect, useRef, useCallback } from 'react';
import { RefreshCw, Wind, Waves, Droplets, TrendingUp, AlertTriangle } from 'lucide-react';
import { useSimulationStore } from '@/stores/simulationStore';
import { api } from '@/lib/api';
import type { RiskAssessment, RiskArea } from '../../shared/types';

type TabKey = 'flow' | 'sediment' | 'waterLevel' | 'timeSeries' | 'risk';

const tabs: { key: TabKey; label: string; icon: typeof Wind }[] = [
  { key: 'flow', label: '流场图', icon: Wind },
  { key: 'sediment', label: '泥沙分布', icon: Waves },
  { key: 'waterLevel', label: '水位图', icon: Droplets },
  { key: 'timeSeries', label: '时间序列', icon: TrendingUp },
  { key: 'risk', label: '风险评级', icon: AlertTriangle },
];

const flowStops: [number, number, number][] = [
  [0, 0, 255], [0, 255, 255], [0, 255, 0], [255, 255, 0], [255, 0, 0],
];
const sedimentStops: [number, number, number][] = [
  [255, 255, 255], [173, 216, 230], [0, 0, 255], [128, 0, 128],
];
const waterStops: [number, number, number][] = [
  [0, 0, 139], [0, 255, 255], [0, 255, 0], [255, 255, 0],
];

function interpolateColor(stops: [number, number, number][], t: number): [number, number, number] {
  const clamped = Math.max(0, Math.min(1, t));
  const seg = stops.length - 1;
  const idx = Math.min(Math.floor(clamped * seg), seg - 1);
  const frac = clamped * seg - idx;
  const a = stops[idx];
  const b = stops[idx + 1];
  return [
    Math.round(a[0] + (b[0] - a[0]) * frac),
    Math.round(a[1] + (b[1] - a[1]) * frac),
    Math.round(a[2] + (b[2] - a[2]) * frac),
  ];
}

function drawColorMap(
  ctx: CanvasRenderingContext2D,
  data: number[][],
  stops: [number, number, number][],
  min: number,
  max: number,
  W: number,
  H: number,
  pad: { top: number; right: number; bottom: number; left: number },
) {
  const rows = data.length;
  if (rows === 0) return;
  const cols = data[0].length;
  if (cols === 0) return;
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;
  const cellW = plotW / cols;
  const cellH = plotH / rows;
  const range = max - min || 1;

  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const t = (data[i][j] - min) / range;
      const [r, g, b] = interpolateColor(stops, t);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(pad.left + j * cellW, pad.top + i * cellH, cellW + 1, cellH + 1);
    }
  }
}

function drawLegend(
  ctx: CanvasRenderingContext2D,
  stops: [number, number, number][],
  min: number,
  max: number,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  for (let i = 0; i < h; i++) {
    const t = 1 - i / h;
    const [r, g, b] = interpolateColor(stops, t);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(x, y + i, w, 1);
  }
  ctx.fillStyle = '#64748b';
  ctx.font = '10px Noto Sans SC, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(max.toFixed(2), x + w + 4, y + 10);
  ctx.fillText(min.toFixed(2), x + w + 4, y + h);
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
  scale: number,
) {
  const len = Math.sqrt(dx * dx + dy * dy) * scale;
  if (len < 2) return;
  const ex = cx + dx * scale;
  const ey = cy + dy * scale;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(ex, ey);
  ctx.stroke();
  const angle = Math.atan2(dy, dx);
  const headLen = Math.min(len * 0.3, 6);
  ctx.beginPath();
  ctx.moveTo(ex, ey);
  ctx.lineTo(ex - headLen * Math.cos(angle - 0.4), ey - headLen * Math.sin(angle - 0.4));
  ctx.moveTo(ex, ey);
  ctx.lineTo(ex - headLen * Math.cos(angle + 0.4), ey - headLen * Math.sin(angle + 0.4));
  ctx.stroke();
}

function computeMinMax(data: number[][]): [number, number] {
  let min = Infinity, max = -Infinity;
  for (const row of data) {
    for (const v of row) {
      if (v < min) min = v;
      if (v > max) max = v;
    }
  }
  if (!isFinite(min)) return [0, 1];
  return [min, max];
}

function useCanvasDraw(
  activeTab: TabKey,
  drawFn: (ctx: CanvasRenderingContext2D, W: number, H: number) => void,
  deps: unknown[],
) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, rect.width, rect.height);
    drawFn(ctx, rect.width, rect.height);
  }, deps);
  return ref;
}

function Placeholder({ message }: { message: string }) {
  return (
    <div className="flex items-center justify-center h-full text-gray-400 text-sm">
      {message}
    </div>
  );
}

export default function Visualization() {
  const { tasks, currentTaskId, flowResult, sedimentResult, timeSeriesData, fetchResults, loading } =
    useSimulationStore();
  const [activeTab, setActiveTab] = useState<TabKey>('flow');
  const [showBedOverlay, setShowBedOverlay] = useState(false);
  const [riskAssessment, setRiskAssessment] = useState<RiskAssessment | null>(null);
  const [riskLoading, setRiskLoading] = useState(false);

  const handleRefresh = () => {
    if (currentTaskId) fetchResults(currentTaskId);
  };

  const handleRiskAssess = async () => {
    if (!currentTaskId) return;
    setRiskLoading(true);
    try {
      const result = await api.risk.assessTask(currentTaskId);
      setRiskAssessment(result);
    } catch (e) {
      console.error(e);
    } finally {
      setRiskLoading(false);
    }
  };

  const pad = { top: 20, right: 60, bottom: 20, left: 20 };

  const flowCanvasRef = useCanvasDraw(activeTab, (ctx, W, H) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    if (!flowResult) { ctx.fillStyle = '#94a3b8'; ctx.font = '14px Noto Sans SC'; ctx.textAlign = 'center'; ctx.fillText('暂无流场数据', W / 2, H / 2); return; }
    const rows = flowResult.velocityU.length;
    const cols = rows > 0 ? flowResult.velocityU[0].length : 0;
    const mag: number[][] = [];
    for (let i = 0; i < rows; i++) {
      mag[i] = [];
      for (let j = 0; j < cols; j++) {
        mag[i][j] = Math.sqrt(flowResult.velocityU[i][j] ** 2 + flowResult.velocityV[i][j] ** 2);
      }
    }
    const [minV, maxV] = computeMinMax(mag);
    drawColorMap(ctx, mag, flowStops, minV, maxV, W, H, pad);
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;
    const cellW = plotW / cols;
    const cellH = plotH / rows;
    const step = Math.max(1, Math.floor(Math.max(rows, cols) / 20));
    const arrowScale = Math.min(cellW, cellH) * step * 0.4;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 1;
    for (let i = step; i < rows; i += step) {
      for (let j = step; j < cols; j += step) {
        const cx = pad.left + (j + 0.5) * cellW;
        const cy = pad.top + (i + 0.5) * cellH;
        drawArrow(ctx, cx, cy, flowResult.velocityU[i][j], flowResult.velocityV[i][j], arrowScale);
      }
    }
    drawLegend(ctx, flowStops, minV, maxV, W - pad.right + 8, pad.top, 14, H - pad.top - pad.bottom);
  }, [activeTab, flowResult]);

  const sedimentCanvasRef = useCanvasDraw(activeTab, (ctx, W, H) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    if (!sedimentResult) { ctx.fillStyle = '#94a3b8'; ctx.font = '14px Noto Sans SC'; ctx.textAlign = 'center'; ctx.fillText('暂无泥沙数据', W / 2, H / 2); return; }
    const [minC, maxC] = computeMinMax(sedimentResult.suspendedConcentration);
    drawColorMap(ctx, sedimentResult.suspendedConcentration, sedimentStops, minC, maxC, W, H, pad);
    if (showBedOverlay) {
      const [minB, maxB] = computeMinMax(sedimentResult.bedElevationChange);
      const rows = sedimentResult.bedElevationChange.length;
      const cols = rows > 0 ? sedimentResult.bedElevationChange[0].length : 0;
      const plotW = W - pad.left - pad.right;
      const plotH = H - pad.top - pad.bottom;
      const cellW = plotW / cols;
      const cellH = plotH / rows;
      const range = maxB - minB || 1;
      for (let i = 0; i < rows; i++) {
        for (let j = 0; j < cols; j++) {
          const t = (sedimentResult.bedElevationChange[i][j] - minB) / range;
          ctx.fillStyle = `rgba(139,69,19,${t * 0.5})`;
          ctx.fillRect(pad.left + j * cellW, pad.top + i * cellH, cellW + 1, cellH + 1);
        }
      }
    }
    drawLegend(ctx, sedimentStops, minC, maxC, W - pad.right + 8, pad.top, 14, H - pad.top - pad.bottom);
  }, [activeTab, sedimentResult, showBedOverlay]);

  const waterLevelCanvasRef = useCanvasDraw(activeTab, (ctx, W, H) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    if (!flowResult) { ctx.fillStyle = '#94a3b8'; ctx.font = '14px Noto Sans SC'; ctx.textAlign = 'center'; ctx.fillText('暂无水位数据', W / 2, H / 2); return; }
    const [minWl, maxWl] = computeMinMax(flowResult.waterLevel);
    drawColorMap(ctx, flowResult.waterLevel, waterStops, minWl, maxWl, W, H, pad);
    drawLegend(ctx, waterStops, minWl, maxWl, W - pad.right + 8, pad.top, 14, H - pad.top - pad.bottom);
  }, [activeTab, flowResult]);

  const timeSeriesCanvasRef = useCanvasDraw(activeTab, (ctx, W, H) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    if (timeSeriesData.length === 0) { ctx.fillStyle = '#94a3b8'; ctx.font = '14px Noto Sans SC'; ctx.textAlign = 'center'; ctx.fillText('暂无时间序列数据', W / 2, H / 2); return; }
    const chartPad = { top: 30, right: 20, bottom: 40, left: 55 };
    const plotW = W - chartPad.left - chartPad.right;
    const plotH = H - chartPad.top - chartPad.bottom;
    let allMin = Infinity, allMax = -Infinity, maxTime = -Infinity, minTime = Infinity;
    for (const s of timeSeriesData) {
      for (const v of [...s.waterLevel, ...s.velocity, ...s.sedimentConcentration]) {
        if (v < allMin) allMin = v;
        if (v > allMax) allMax = v;
      }
      for (const t of s.time) {
        if (t < minTime) minTime = t;
        if (t > maxTime) maxTime = t;
      }
    }
    if (!isFinite(allMin)) { allMin = 0; allMax = 1; }
    const timeRange = maxTime - minTime || 1;
    const valRange = allMax - allMin || 1;
    const toX = (t: number) => chartPad.left + ((t - minTime) / timeRange) * plotW;
    const toY = (v: number) => chartPad.top + (1 - (v - allMin) / valRange) * plotH;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const y = chartPad.top + (i / 5) * plotH;
      ctx.beginPath(); ctx.moveTo(chartPad.left, y); ctx.lineTo(chartPad.left + plotW, y); ctx.stroke();
      ctx.fillStyle = '#94a3b8'; ctx.font = '10px JetBrains Mono'; ctx.textAlign = 'right';
      ctx.fillText((allMax - (i / 5) * valRange).toFixed(1), chartPad.left - 6, y + 3);
    }
    for (let i = 0; i <= 5; i++) {
      const x = chartPad.left + (i / 5) * plotW;
      ctx.beginPath(); ctx.moveTo(x, chartPad.top); ctx.lineTo(x, chartPad.top + plotH); ctx.stroke();
      ctx.fillStyle = '#94a3b8'; ctx.font = '10px JetBrains Mono'; ctx.textAlign = 'center';
      ctx.fillText((minTime + (i / 5) * timeRange).toFixed(0), x, chartPad.top + plotH + 16);
    }
    ctx.fillStyle = '#64748b'; ctx.font = '10px Noto Sans SC'; ctx.textAlign = 'center';
    ctx.fillText('时间 (s)', chartPad.left + plotW / 2, H - 6);
    const lines: { key: 'waterLevel' | 'velocity' | 'sedimentConcentration'; color: string }[] = [
      { key: 'waterLevel', color: '#3b82f6' },
      { key: 'velocity', color: '#22c55e' },
      { key: 'sedimentConcentration', color: '#f97316' },
    ];
    for (const s of timeSeriesData) {
      for (const line of lines) {
        ctx.strokeStyle = line.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = 0; i < s.time.length; i++) {
          const x = toX(s.time[i]);
          const y = toY(s[line.key][i]);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
    let lx = chartPad.left + 8;
    const ly = chartPad.top + 14;
    const lineLabels = [
      { color: '#3b82f6', label: '水位' },
      { color: '#22c55e', label: '流速' },
      { color: '#f97316', label: '含沙量' },
    ];
    for (const ll of lineLabels) {
      ctx.fillStyle = ll.color; ctx.fillRect(lx, ly - 8, 12, 3);
      ctx.fillStyle = '#64748b'; ctx.font = '10px Noto Sans SC'; ctx.textAlign = 'left';
      ctx.fillText(ll.label, lx + 16, ly);
      lx += 60;
    }
    let slx = chartPad.left + plotW - 100;
    for (const s of timeSeriesData) {
      ctx.fillStyle = '#64748b'; ctx.font = '10px Noto Sans SC'; ctx.textAlign = 'right';
      ctx.fillText(s.sectionId, slx + 100, ly);
      slx -= 70;
    }
  }, [activeTab, timeSeriesData]);

  const riskCanvasRef = useCanvasDraw(activeTab, (ctx, W, H) => {
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 20) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y <= H; y += 20) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    if (!riskAssessment) { ctx.fillStyle = '#94a3b8'; ctx.font = '14px Noto Sans SC'; ctx.textAlign = 'center'; ctx.fillText('点击"评估风险"按钮进行风险评估', W / 2, H / 2); return; }
    const allAreas = [...riskAssessment.highRiskAreas, ...riskAssessment.mediumRiskAreas];
    const rows = flowResult?.velocityU.length || 30;
    const cols = flowResult?.velocityU[0]?.length || 60;
    const cellW = W / cols, cellH = H / rows;
    const colors: Record<string, Record<string, string>> = { velocity: { high: '#dc2626', medium: '#f59e0b' }, erosion: { high: '#ea580c', medium: '#fb923c' }, deposition: { high: '#7c3aed', medium: '#a78bfa' } };
    const opacity: Record<string, number> = { high: 0.7, medium: 0.4 };
    for (const area of allAreas) {
      ctx.fillStyle = colors[area.riskType][area.riskLevel];
      ctx.globalAlpha = opacity[area.riskLevel];
      ctx.fillRect(area.j * cellW, area.i * cellH, cellW + 1, cellH + 1);
    }
    ctx.globalAlpha = 1;
    const topAreas = [...riskAssessment.highRiskAreas].sort((a, b) => b.value - a.value).slice(0, 5);
    ctx.font = 'bold 10px Noto Sans SC';
    for (let idx = 0; idx < topAreas.length; idx++) {
      const area = topAreas[idx];
      const cx = (area.j + 0.5) * cellW, cy = (area.i + 0.5) * cellH;
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#000'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(idx + 1), cx, cy);
    }
  }, [activeTab, riskAssessment, flowResult]);

  const canvasMap: Record<TabKey, React.RefObject<HTMLCanvasElement | null>> = {
    flow: flowCanvasRef,
    sediment: sedimentCanvasRef,
    waterLevel: waterLevelCanvasRef,
    timeSeries: timeSeriesCanvasRef,
    risk: riskCanvasRef,
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-4 py-2 border-b border-gray-200 bg-white shrink-0">
        <select
          value={currentTaskId ?? ''}
          onChange={(e) => {
            const id = e.target.value;
            if (id) fetchResults(id);
          }}
          className="text-sm border border-gray-300 rounded px-2 py-1"
        >
          <option value="">选择任务</option>
          {tasks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.config.name}
            </option>
          ))}
        </select>
        <button className="btn-secondary flex items-center gap-1 text-sm" onClick={handleRefresh} disabled={!currentTaskId || loading}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />刷新数据
        </button>
        <div className="flex items-center gap-1 ml-4">
          {tabs.map((tab) => {
            const Icon = tab.icon, isActive = activeTab === tab.key;
            return (
              <button key={tab.key} onClick={() => setActiveTab(tab.key)} className={`relative px-3 py-1.5 text-sm font-medium transition-colors ${isActive ? 'text-primary-600' : 'text-gray-500 hover:text-gray-700'}`}>
                <span className="flex items-center gap-1"><Icon size={14} />{tab.label}</span>
                {isActive && <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary-500 rounded-full" />}
              </button>
            );
          })}
        </div>
        {activeTab === 'sediment' && sedimentResult && (
          <label className="flex items-center gap-1.5 ml-auto text-sm text-gray-600 cursor-pointer">
            <input type="checkbox" checked={showBedOverlay} onChange={(e) => setShowBedOverlay(e.target.checked)} className="rounded border-gray-300" />河床冲淤叠加
          </label>
        )}
      </div>
      <div className="flex-1 relative bg-gray-50">
        {tabs.map((tab) => (
          <div
            key={tab.key}
            className={`absolute inset-0 ${activeTab === tab.key ? 'block' : 'hidden'}`}
          >
            {tab.key !== 'risk' ? (
              <canvas
                ref={canvasMap[tab.key]}
                className="w-full h-full"
                style={{ minHeight: 300 }}
              />
            ) : (
              <div className="flex h-full">
                <div className="flex-1 flex flex-col">
                  <div className="flex items-center gap-4 p-3 bg-white border-b">
                    <button
                      className="btn-primary flex items-center gap-1 text-sm"
                      onClick={handleRiskAssess}
                      disabled={!currentTaskId || riskLoading}
                    >
                      <AlertTriangle size={14} className={riskLoading ? 'animate-spin' : ''} />
                      评估风险
                    </button>
                    {riskAssessment && (
                      <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                        riskAssessment.overallRisk === 'safe' ? 'bg-green-100 text-green-700' :
                        riskAssessment.overallRisk === 'caution' ? 'bg-yellow-100 text-yellow-700' :
                        'bg-red-100 text-red-700'
                      }`}>
                        {riskAssessment.overallRisk === 'safe' ? '安全' :
                         riskAssessment.overallRisk === 'caution' ? '需注意' : '高风险'}
                      </span>
                    )}
                  </div>
                  <div className="flex-1">
                    <canvas
                      ref={canvasMap.risk}
                      className="w-full h-full"
                      style={{ minHeight: 300 }}
                    />
                  </div>
                </div>
                <div className="w-48 bg-white border-l p-3 flex flex-col gap-3 overflow-y-auto">
                  <div>
                    <h3 className="text-xs font-semibold text-gray-700 mb-2">风险图例</h3>
                    <div className="space-y-2 text-xs">
                      <div className="text-gray-600">流速风险</div>
                      <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded" style={{background:'#dc2626'}}/>高</div>
                      <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded" style={{background:'#f59e0b'}}/>中</div>
                      <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded" style={{background:'#fbbf24'}}/>低</div>
                      <div className="text-gray-600 pt-1">冲刷风险</div>
                      <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded" style={{background:'#ea580c'}}/>高</div>
                      <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded" style={{background:'#fb923c'}}/>中</div>
                      <div className="text-gray-600 pt-1">淤积风险</div>
                      <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded" style={{background:'#7c3aed'}}/>高</div>
                      <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded" style={{background:'#a78bfa'}}/>中</div>
                    </div>
                  </div>
                  {riskAssessment && (
                    <div>
                      <h3 className="text-xs font-semibold text-gray-700 mb-2">统计信息</h3>
                      <div className="space-y-1.5 text-xs">
                        <div className="p-1.5 bg-gray-50 rounded">
                          <div className="text-gray-500">最大冲刷</div>
                          <div className="font-medium text-orange-600">{riskAssessment.maxErosion.toFixed(3)}m</div>
                        </div>
                        <div className="p-1.5 bg-gray-50 rounded">
                          <div className="text-gray-500">最大淤积</div>
                          <div className="font-medium text-purple-600">{riskAssessment.maxDeposition.toFixed(3)}m</div>
                        </div>
                        <div className="p-1.5 bg-gray-50 rounded">
                          <div className="text-gray-500">最大流速</div>
                          <div className="font-medium text-red-600">({riskAssessment.maxVelocityZone.i},{riskAssessment.maxVelocityZone.j})</div>
                          <div className="text-gray-500">{riskAssessment.maxVelocityZone.value.toFixed(2)}m/s</div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
