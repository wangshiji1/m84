import { useEffect, useRef, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSimulationStore } from '@/stores/simulationStore';
import { Play, Pause, Square, Eye, Cpu, MemoryStick, AlertTriangle, RefreshCw } from 'lucide-react';

const RADIUS = 80;
const STROKE = 10;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function CircularProgress({ percent }: { percent: number }) {
  const offset = CIRCUMFERENCE * (1 - percent / 100);
  return (
    <div className="relative flex items-center justify-center">
      <svg width={2 * (RADIUS + STROKE)} height={2 * (RADIUS + STROKE)}>
        <circle
          cx={RADIUS + STROKE}
          cy={RADIUS + STROKE}
          r={RADIUS}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth={STROKE}
        />
        <circle
          cx={RADIUS + STROKE}
          cy={RADIUS + STROKE}
          r={RADIUS}
          fill="none"
          stroke="var(--color-primary)"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${RADIUS + STROKE} ${RADIUS + STROKE})`}
          className="transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      <span className="absolute text-3xl font-bold text-navy-900">
        {Math.round(percent)}%
      </span>
    </div>
  );
}

function ConvergenceChart({ data }: { data: { time: number; massResidual: number; momentumResidual: number; sedimentResidual: number }[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const W = rect.width;
    const H = rect.height;
    const pad = { top: 20, right: 20, bottom: 30, left: 55 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    const logMin = -6;
    const logMax = 1;
    const logRange = logMax - logMin;

    const toY = (val: number) => {
      const logVal = Math.log10(Math.max(val, 1e-10));
      const ratio = (logMax - logVal) / logRange;
      return pad.top + ratio * plotH;
    };

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    for (let i = logMin; i <= logMax; i++) {
      const y = toY(Math.pow(10, i));
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + plotW, y);
      ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px JetBrains Mono, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`1e${i}`, pad.left - 6, y + 3);
    }

    const maxTime = data.length > 0 ? data[data.length - 1].time : 1;
    const minTime = data.length > 0 ? data[0].time : 0;
    const timeRange = maxTime - minTime || 1;
    const toX = (t: number) => pad.left + ((t - minTime) / timeRange) * plotW;

    if (data.length < 2) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '12px Noto Sans SC, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('等待收敛数据...', W / 2, H / 2);
      return;
    }

    const lines: { key: 'massResidual' | 'momentumResidual' | 'sedimentResidual'; color: string; label: string }[] = [
      { key: 'massResidual', color: '#3b82f6', label: '质量' },
      { key: 'momentumResidual', color: '#22c55e', label: '动量' },
      { key: 'sedimentResidual', color: '#f97316', label: '泥沙' },
    ];

    for (const line of lines) {
      ctx.strokeStyle = line.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      data.forEach((d, i) => {
        const x = toX(d.time);
        const y = toY(d[line.key]);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    ctx.fillStyle = '#64748b';
    ctx.font = '10px Noto Sans SC, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('迭代步数', pad.left + plotW / 2, H - 4);

    let legendX = pad.left + 8;
    const legendY = pad.top + 12;
    for (const line of lines) {
      ctx.fillStyle = line.color;
      ctx.fillRect(legendX, legendY - 8, 12, 3);
      ctx.fillStyle = '#64748b';
      ctx.font = '10px Noto Sans SC, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(line.label, legendX + 16, legendY);
      legendX += 58;
    }
  }, [data]);

  return <canvas ref={canvasRef} className="w-full h-full" style={{ minHeight: 200 }} />;
}

function ResourceMonitor({ threads, isRunning }: { threads: number; isRunning: boolean }) {
  const threadBars = useMemo(() => {
    return Array.from({ length: threads }, (_, i) => ({
      id: i,
      load: isRunning ? Math.random() * 0.6 + 0.3 : 0,
    }));
  }, [threads, isRunning]);

  const memoryPercent = isRunning ? Math.random() * 0.4 + 0.35 : 0.05;

  return (
    <div className="space-y-3">
      <div>
        <div className="text-xs text-gray-500 mb-2">并行线程</div>
        <div className="space-y-1.5">
          {threadBars.map((t) => (
            <div key={t.id} className="flex items-center gap-2">
              <span className="text-xs text-gray-400 w-8">T{t.id}</span>
              <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-primary-400 to-primary-600 rounded-full transition-all duration-700"
                  style={{ width: `${t.load * 100}%` }}
                />
              </div>
              <span className="text-xs text-gray-400 w-10 text-right">
                {Math.round(t.load * 100)}%
              </span>
            </div>
          ))}
        </div>
      </div>
      <div>
        <div className="text-xs text-gray-500 mb-2 flex items-center gap-1">
          <MemoryStick size={12} />
          内存使用
        </div>
        <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-blue-400 to-blue-600 rounded-full transition-all duration-700"
            style={{ width: `${memoryPercent * 100}%` }}
          />
        </div>
        <div className="text-xs text-gray-400 mt-1">
          {(memoryPercent * 8192).toFixed(0)} MB / 8192 MB
        </div>
      </div>
    </div>
  );
}

export default function Monitor() {
  const navigate = useNavigate();
  const [engineInfo, setEngineInfo] = useState<{ divergenceCount: number; lastError: string | null }>({ divergenceCount: 0, lastError: null });
  const {
    tasks,
    currentTaskId,
    convergenceData,
    pollProgress,
    fetchConvergence,
    startTask,
    pauseTask,
    resumeTask,
    stopTask,
    setCurrentTask,
  } = useSimulationStore();

  const currentTask = useMemo(
    () => tasks.find((t) => t.id === currentTaskId) ?? null,
    [tasks, currentTaskId],
  );

  const isRunning = currentTask?.status === 'running';

  const elapsed = useMemo(() => {
    if (!currentTask?.startTime) return null;
    const start = new Date(currentTask.startTime).getTime();
    const end = currentTask.endTime
      ? new Date(currentTask.endTime).getTime()
      : Date.now();
    const sec = Math.floor((end - start) / 1000);
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }, [currentTask]);

  useEffect(() => {
    if (!isRunning || !currentTaskId) return;
    const id = setInterval(async () => {
      pollProgress(currentTaskId);
      fetchConvergence(currentTaskId);
      try {
        const res = await fetch(`/api/simulations/${currentTaskId}/progress`);
        const json = await res.json();
        if (json.success && json.data) {
          setEngineInfo({
            divergenceCount: json.data.divergenceCount || 0,
            lastError: json.data.lastError || null,
          });
        }
      } catch {}
    }, 2000);
    return () => clearInterval(id);
  }, [isRunning, currentTaskId, pollProgress, fetchConvergence]);

  const badgeClass = currentTask
    ? `badge-${currentTask.status}`
    : '';

  const statusLabel: Record<string, string> = {
    pending: '等待中',
    running: '运行中',
    paused: '已暂停',
    completed: '已完成',
    failed: '失败',
  };

  return (
    <div className="grid grid-cols-3 gap-5 h-full p-5">
      <div className="col-span-2 space-y-5">
        <div className="card">
          <div className="card-header">
            <h2 className="section-title">仿真监控</h2>
            <select
              value={currentTaskId ?? ''}
              onChange={(e) => setCurrentTask(e.target.value)}
              className="text-sm"
            >
              <option value="">选择任务</option>
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.config.name}
                </option>
              ))}
            </select>
          </div>
          <div className="card-body">
            {!currentTask ? (
              <div className="flex items-center justify-center h-64 text-gray-400 text-sm">
                请先创建仿真任务
              </div>
            ) : (
              <div className="flex flex-col items-center gap-4 py-4">
                <CircularProgress percent={currentTask.progress} />

                {badgeClass && (
                  <span className={badgeClass}>
                    {statusLabel[currentTask.status] ?? currentTask.status}
                  </span>
                )}

                <div className="text-sm text-gray-500">
                  当前步数{' '}
                  <span className="font-mono font-bold text-navy-900">
                    {currentTask.currentStep}
                  </span>
                  {' / '}
                  <span className="font-mono">
                    {currentTask.totalSteps}
                  </span>
                </div>

                {elapsed && (
                  <div className="text-sm text-gray-400 flex items-center gap-1">
                    ⏱ {elapsed}
                  </div>
                )}

                <div className="flex gap-3 mt-2">
                  {currentTask.status === 'pending' && (
                    <button
                      className="btn-primary flex items-center gap-1"
                      onClick={() => startTask(currentTask.id)}
                    >
                      <Play size={14} /> 启动
                    </button>
                  )}
                  {currentTask.status === 'running' && (
                    <>
                      <button
                        className="btn-secondary flex items-center gap-1"
                        onClick={() => pauseTask(currentTask.id)}
                      >
                        <Pause size={14} /> 暂停
                      </button>
                      <button
                        className="btn-danger flex items-center gap-1"
                        onClick={() => stopTask(currentTask.id)}
                      >
                        <Square size={14} /> 停止
                      </button>
                    </>
                  )}
                  {currentTask.status === 'paused' && (
                    <>
                      <button
                        className="btn-primary flex items-center gap-1"
                        onClick={() => resumeTask(currentTask.id)}
                      >
                        <Play size={14} /> 继续
                      </button>
                      <button
                        className="btn-danger flex items-center gap-1"
                        onClick={() => stopTask(currentTask.id)}
                      >
                        <Square size={14} /> 停止
                      </button>
                    </>
                  )}
                  {currentTask.status === 'completed' && (
                    <button
                      className="btn-primary flex items-center gap-1"
                      onClick={() => navigate('/visualization')}
                    >
                      <Eye size={14} /> 查看结果
                    </button>
                  )}
                </div>

                {currentTask.status === 'failed' && currentTask.errorMessage && (
                  <div className="text-sm text-red-500 mt-2 flex items-start gap-1.5 max-w-md">
                    <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                    <span>{currentTask.errorMessage}</span>
                  </div>
                )}

                {(engineInfo.divergenceCount > 0 || engineInfo.lastError) && currentTask.status === 'running' && (
                  <div className="mt-2 px-3 py-2 bg-yellow-50 border border-yellow-200 rounded-lg max-w-md">
                    <div className="flex items-center gap-1.5 text-yellow-700 text-xs font-medium mb-1">
                      <AlertTriangle size={12} />
                      数值稳定性警告
                    </div>
                    {engineInfo.divergenceCount > 0 && (
                      <div className="text-xs text-yellow-600">
                        发散回退次数: <span className="font-mono font-bold">{engineInfo.divergenceCount}</span>，系统已自动缩减时间步长
                      </div>
                    )}
                    {engineInfo.lastError && (
                      <div className="text-xs text-yellow-600 mt-0.5">{engineInfo.lastError}</div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="col-span-1 space-y-5">
        <div className="card">
          <div className="card-header">
            <h3 className="section-title">收敛曲线</h3>
          </div>
          <div className="card-body">
            <ConvergenceChart data={convergenceData} />
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="section-title flex items-center gap-1">
              <Cpu size={14} /> 资源监控
            </h3>
          </div>
          <div className="card-body">
            <ResourceMonitor
              threads={currentTask?.config.computation.parallelThreads ?? 4}
              isRunning={isRunning}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
