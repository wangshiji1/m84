import { useState, useEffect } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Play,
  RotateCcw,
  Activity,
  Mountain,
  Droplets,
  GitBranch,
  Settings2,
  Layers,
  X,
  Trash2,
} from 'lucide-react';
import { useSimulationStore } from '@/stores/simulationStore';
import { useTemplateStore } from '@/stores/templateStore';
import type { WorkMode } from '../../shared/types';

function CollapsibleCard({
  title,
  icon: Icon,
  children,
  defaultOpen = true,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="card">
      <div className="card-header cursor-pointer select-none" onClick={() => setOpen(!open)}>
        <div className="flex items-center gap-2">
          <Icon className="w-4 h-4 text-primary-500" />
          <span className="font-semibold text-navy-900">{title}</span>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
      </div>
      {open && <div className="card-body">{children}</div>}
    </div>
  );
}

function TimeSeriesTable({ data, headers }: { data: { time: number; value: number }[]; headers: [string, string] }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-gray-100 text-gray-500">
          <th className="py-1.5 text-left font-medium">{headers[0]}</th>
          <th className="py-1.5 text-left font-medium">{headers[1]}</th>
        </tr>
      </thead>
      <tbody>
        {data.map((p, i) => (
          <tr key={i} className="border-b border-gray-50">
            <td className="py-1 text-gray-700">{p.time}</td>
            <td className="py-1 text-gray-700">{p.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const workModes: { mode: WorkMode; label: string; desc: string }[] = [
  { mode: 'normal', label: '常规工况', desc: '适用于日常河道水沙运动模拟' },
  { mode: 'flood', label: '汛期工况', desc: '适用于洪水期大流量高含沙量模拟' },
  { mode: 'flood_release', label: '泄洪工况', desc: '适用于水库泄洪等极端工况，瞬变流模拟，强稳定性要求' },
];

export default function SimulationConfig() {
  const { config, setConfig, updateConfig, updateTerrain, updateHydroSediment, updateBoundary, updateComputation, setWorkMode, createTask, startTask } = useSimulationStore();
  const { templates, fetchTemplates, createTemplate, deleteTemplate, applyTemplate } = useTemplateStore();
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [templateCategory, setTemplateCategory] = useState<'river' | 'flood' | 'reservoir' | 'custom'>('river');
  const [templateDescription, setTemplateDescription] = useState('');

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  const handleApplyTemplate = () => {
    const template = templates.find(t => t.id === selectedTemplateId);
    if (template) {
      const mergedConfig = applyTemplate(template, config);
      setConfig(mergedConfig);
    }
  };

  const handleSaveTemplate = async () => {
    if (!templateName.trim()) return;
    await createTemplate(templateName, templateDescription, templateCategory, config);
    setShowSaveDialog(false);
    setTemplateName('');
    setTemplateDescription('');
  };

  const handleStart = async () => {
    const task = await createTask();
    if (task) await startTask(task.id);
  };

  const handleReset = () => window.location.reload();

  return (
    <div className="space-y-4 p-6 max-w-5xl mx-auto">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">仿真配置</h1>
          <p className="text-sm text-gray-500 mt-1">配置水沙耦合仿真参数，启动计算任务</p>
        </div>
        <div className="flex gap-3">
          <button className="btn-secondary flex items-center gap-1.5" onClick={handleReset}>
            <RotateCcw className="w-4 h-4" />重置
          </button>
          <button className="btn-primary flex items-center gap-1.5" onClick={handleStart}>
            <Play className="w-4 h-4" />启动仿真
          </button>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-primary-500" />
            <span className="font-semibold text-navy-900">方案模板</span>
          </div>
        </div>
        <div className="card-body">
          <div className="flex items-end gap-4">
            <div className="flex-1">
              <label className="text-xs font-medium text-gray-500 mb-1 block">选择模板</label>
              <select className="w-full" value={selectedTemplateId} onChange={(e) => setSelectedTemplateId(e.target.value)}>
                <option value="">请选择模板</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              className="btn-primary"
              onClick={handleApplyTemplate}
              disabled={!selectedTemplateId}
            >
              应用
            </button>
            <button className="btn-secondary" onClick={() => setShowSaveDialog(true)}>
              保存为模板
            </button>
          </div>
          {selectedTemplateId && (
            <div className="mt-3">
              {(() => {
                const t = templates.find(tpl => tpl.id === selectedTemplateId);
                if (!t) return null;
                return (
                  <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <div className="flex items-center gap-2">
                      {t.isBuiltIn && (
                        <span className="px-2 py-0.5 text-[10px] font-medium bg-primary-100 text-primary-700 rounded-full">
                          内置
                        </span>
                      )}
                      <span className="text-sm text-gray-600">{t.description}</span>
                    </div>
                    {!t.isBuiltIn && (
                      <button
                        className="text-gray-400 hover:text-red-500 transition-colors"
                        onClick={() => deleteTemplate(t.id)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      </div>

      {showSaveDialog && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4">
            <div className="flex items-center justify-between p-4 border-b border-gray-100">
              <h3 className="font-semibold text-navy-900">保存为模板</h3>
              <button className="text-gray-400 hover:text-gray-600" onClick={() => setShowSaveDialog(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-4">
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 block">模板名称</label>
                <input
                  type="text"
                  className="w-full"
                  placeholder="输入模板名称"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 block">分类</label>
                <select
                  className="w-full"
                  value={templateCategory}
                  onChange={(e) => setTemplateCategory(e.target.value as any)}
                >
                  <option value="river">河道</option>
                  <option value="flood">防洪</option>
                  <option value="reservoir">水库</option>
                  <option value="custom">自定义</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 block">描述</label>
                <textarea
                  className="w-full resize-none h-20"
                  placeholder="输入模板描述"
                  value={templateDescription}
                  onChange={(e) => setTemplateDescription(e.target.value)}
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 p-4 border-t border-gray-100">
              <button className="btn-secondary" onClick={() => setShowSaveDialog(false)}>
                取消
              </button>
              <button className="btn-primary" onClick={handleSaveTemplate} disabled={!templateName.trim()}>
                保存
              </button>
            </div>
          </div>
        </div>
      )}

      <CollapsibleCard title="工况模式" icon={Activity}>
        <div className="grid grid-cols-3 gap-4">
          {workModes.map((w) => (
            <div
              key={w.mode}
              onClick={() => setWorkMode(w.mode)}
              className={`rounded-xl border-2 p-4 cursor-pointer transition-all ${
                config.workMode === w.mode
                  ? 'border-primary-500 bg-primary-50'
                  : 'border-gray-200 bg-white hover:border-gray-300'
              }`}
            >
              <div className={`font-semibold ${config.workMode === w.mode ? 'text-primary-700' : 'text-navy-900'}`}>
                {w.label}
              </div>
              <div className="text-xs text-gray-500 mt-1">{w.desc}</div>
            </div>
          ))}
        </div>
      </CollapsibleCard>

      <CollapsibleCard title="地形参数" icon={Mountain}>
        <div className="grid grid-cols-2 gap-x-6 gap-y-3">
          <div>
            <label className="text-xs font-medium text-gray-500 mb-1 block">方案名称</label>
            <input type="text" className="w-full" value={config.name} onChange={(e) => updateConfig({ name: e.target.value })} />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-500 mb-1 block">断面数量</label>
            <input type="text" className="w-full bg-gray-50" value={config.terrain.crossSections.length} readOnly />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-500 mb-1 block">网格行数</label>
            <input type="number" className="w-full" value={config.terrain.gridRows} onChange={(e) => updateTerrain({ gridRows: +e.target.value })} />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-500 mb-1 block">网格列数</label>
            <input type="number" className="w-full" value={config.terrain.gridCols} onChange={(e) => updateTerrain({ gridCols: +e.target.value })} />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-500 mb-1 block">网格尺寸(m)</label>
            <input type="number" className="w-full" value={config.terrain.cellSize} onChange={(e) => updateTerrain({ cellSize: +e.target.value })} />
          </div>
        </div>
      </CollapsibleCard>

      <CollapsibleCard title="水沙参数" icon={Droplets}>
        <div className="space-y-4">
          <div>
            <div className="text-xs font-medium text-gray-500 mb-2">入流过程线</div>
            <TimeSeriesTable data={config.hydroSediment.inflowHydrograph} headers={['时间(s)', '流量(m³/s)']} />
          </div>
          <div>
            <div className="text-xs font-medium text-gray-500 mb-2">含沙量过程</div>
            <TimeSeriesTable data={config.hydroSediment.sedimentConcentration} headers={['时间(s)', '含沙量(kg/m³)']} />
          </div>
          <div>
            <div className="text-xs font-medium text-gray-500 mb-2">泥沙粒径级配</div>
            <div className="flex gap-1 items-end h-20">
              {config.hydroSediment.sedimentSizeDistribution.percentages.map((p, i) => (
                <div key={i} className="flex-1 flex flex-col items-center gap-1">
                  <div
                    className="w-full bg-primary-400 rounded-t"
                    style={{ height: `${(p / Math.max(...config.hydroSediment.sedimentSizeDistribution.percentages)) * 60}px` }}
                  />
                  <span className="text-[10px] text-gray-400">{config.hydroSediment.sedimentSizeDistribution.diameters[i]}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="w-48">
            <label className="text-xs font-medium text-gray-500 mb-1 block">水温(°C)</label>
            <input type="number" className="w-full" value={config.hydroSediment.waterTemperature} onChange={(e) => updateHydroSediment({ waterTemperature: +e.target.value })} />
          </div>
        </div>
      </CollapsibleCard>

      <CollapsibleCard title="边界条件" icon={GitBranch}>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-6">
            <div>
              <label className="text-xs font-medium text-gray-500 mb-1 block">上游边界类型</label>
              <select className="w-full" value={config.boundary.upstreamType} onChange={(e) => updateBoundary({ upstreamType: e.target.value as 'discharge' | 'water_level' })}>
                <option value="discharge">流量</option>
                <option value="water_level">水位</option>
              </select>
              <div className="mt-2">
                <TimeSeriesTable data={config.boundary.upstreamValue} headers={['时间(s)', '值']} />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-500 mb-1 block">下游边界类型</label>
              <select className="w-full" value={config.boundary.downstreamType} onChange={(e) => updateBoundary({ downstreamType: e.target.value as 'water_level' | 'discharge' | 'rating_curve' })}>
                <option value="water_level">水位</option>
                <option value="discharge">流量</option>
                <option value="rating_curve">水位流量关系</option>
              </select>
              <div className="mt-2">
                <TimeSeriesTable data={config.boundary.downstreamValue} headers={['时间(s)', '值']} />
              </div>
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-gray-500 mb-2">泥沙边界</div>
            <div className="grid grid-cols-2 gap-6">
              <div>
                <div className="text-xs text-gray-400 mb-1">上游</div>
                <TimeSeriesTable data={config.boundary.sedimentBoundary.upstream} headers={['时间(s)', '含沙量(kg/m³)']} />
              </div>
              <div>
                <div className="text-xs text-gray-400 mb-1">下游</div>
                <TimeSeriesTable data={config.boundary.sedimentBoundary.downstream} headers={['时间(s)', '含沙量(kg/m³)']} />
              </div>
            </div>
          </div>
        </div>
      </CollapsibleCard>

      <CollapsibleCard title="计算参数" icon={Settings2}>
        <div className="grid grid-cols-2 gap-x-6 gap-y-3">
          <div>
            <label className="text-xs font-medium text-gray-500 mb-1 block">时间步长(s)</label>
            <input type="number" className="w-full" value={config.computation.timeStep} onChange={(e) => updateComputation({ timeStep: +e.target.value })} />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-500 mb-1 block">仿真总时长(s)</label>
            <input type="number" className="w-full" value={config.computation.totalDuration} onChange={(e) => updateComputation({ totalDuration: +e.target.value })} />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-500 mb-1 block">收敛精度</label>
            <input type="number" className="w-full" value={config.computation.convergenceTolerance} onChange={(e) => updateComputation({ convergenceTolerance: +e.target.value })} />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-500 mb-1 block">最大迭代次数</label>
            <input type="number" className="w-full" value={config.computation.maxIterations} onChange={(e) => updateComputation({ maxIterations: +e.target.value })} />
          </div>
        </div>
        <div className="mt-4">
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-medium text-gray-500">并行线程数</label>
            <span className="text-sm font-semibold text-primary-600">{config.computation.parallelThreads}</span>
          </div>
          <input
            type="range"
            min={1}
            max={16}
            value={config.computation.parallelThreads}
            onChange={(e) => updateComputation({ parallelThreads: +e.target.value })}
            className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-primary-500"
          />
          <div className="flex justify-between text-[10px] text-gray-400 mt-0.5">
            <span>1</span><span>4</span><span>8</span><span>12</span><span>16</span>
          </div>
        </div>
      </CollapsibleCard>
    </div>
  );
}
