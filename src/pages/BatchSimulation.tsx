import { useState } from 'react';
import { Plus, Play, Eye, X, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSimulationStore } from '@/stores/simulationStore';
import type { BatchTask, SimulationConfig, WorkMode } from '../../shared/types';

interface SimConfigItem {
  name: string;
  workMode: WorkMode;
}

const statusLabel: Record<string, string> = {
  pending: '等待中',
  running: '运行中',
  completed: '已完成',
  failed: '失败',
};

export default function BatchSimulation() {
  const { config } = useSimulationStore();
  const [batches, setBatches] = useState<BatchTask[]>([]);
  const [showDialog, setShowDialog] = useState(false);
  const [batchName, setBatchName] = useState('');
  const [configs, setConfigs] = useState<SimConfigItem[]>([{ name: '方案1', workMode: 'normal' }]);

  const addConfig = () => {
    setConfigs(prev => [...prev, { name: `方案${prev.length + 1}`, workMode: 'normal' }]);
  };

  const removeConfig = (index: number) => {
    setConfigs(prev => prev.filter((_, i) => i !== index));
  };

  const updateConfig = (index: number, field: keyof SimConfigItem, value: string) => {
    setConfigs(prev => prev.map((c, i) => (i === index ? { ...c, [field]: value } : c)));
  };

  const handleCreate = async () => {
    if (!batchName.trim()) return;
    const fullConfigs: SimulationConfig[] = configs.map(c => ({
      ...config,
      name: c.name,
      workMode: c.workMode,
    }));
    try {
      const batch = await api.batch.create(batchName, fullConfigs);
      setBatches(prev => [...prev, batch]);
      setShowDialog(false);
      setBatchName('');
      setConfigs([{ name: '方案1', workMode: 'normal' }]);
    } catch {
      /* ignore */
    }
  };

  const handleStart = async (id: string) => {
    try {
      const updated = await api.batch.start(id);
      setBatches(prev => prev.map(b => (b.id === id ? updated : b)));
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="space-y-4 p-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">批量仿真</h1>
          <p className="text-sm text-gray-500 mt-1">管理批量仿真方案，批量启动计算任务</p>
        </div>
        <button className="btn-primary flex items-center gap-1.5" onClick={() => setShowDialog(true)}>
          <Plus className="w-4 h-4" />新建批量方案
        </button>
      </div>

      {showDialog && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-navy-900">新建批量方案</h2>
              <button onClick={() => setShowDialog(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="text-xs font-medium text-gray-500 mb-1 block">方案名称</label>
              <input
                type="text"
                className="w-full"
                value={batchName}
                onChange={e => setBatchName(e.target.value)}
                placeholder="输入批量方案名称"
              />
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-gray-500">仿真配置列表</div>
              {configs.map((c, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input
                    type="text"
                    className="flex-1"
                    value={c.name}
                    onChange={e => updateConfig(i, 'name', e.target.value)}
                    placeholder="配置名称"
                  />
                  <select
                    className="w-32"
                    value={c.workMode}
                    onChange={e => updateConfig(i, 'workMode', e.target.value)}
                  >
                    <option value="normal">常规工况</option>
                    <option value="flood">汛期工况</option>
                  </select>
                  {configs.length > 1 && (
                    <button onClick={() => removeConfig(i)} className="text-red-400 hover:text-red-600">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
              <button onClick={addConfig} className="text-sm text-primary-600 hover:text-primary-700 flex items-center gap-1">
                <Plus className="w-3 h-3" />添加配置
              </button>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button className="btn-secondary" onClick={() => setShowDialog(false)}>取消</button>
              <button className="btn-primary" onClick={handleCreate}>创建</button>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h2 className="section-title">批量方案列表</h2>
        </div>
        <div className="card-body">
          {batches.length === 0 ? (
            <div className="text-center text-gray-400 text-sm py-12">暂无批量方案，点击上方按钮创建</div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-gray-500">
                  <th className="py-2 text-left font-medium">方案名称</th>
                  <th className="py-2 text-left font-medium">状态</th>
                  <th className="py-2 text-left font-medium">进度</th>
                  <th className="py-2 text-right font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {batches.map(batch => (
                  <tr key={batch.id} className="border-b border-gray-50">
                    <td className="py-3 text-gray-800 font-medium">{batch.name}</td>
                    <td className="py-3">
                      <span className={`badge-${batch.status}`}>
                        {statusLabel[batch.status] ?? batch.status}
                      </span>
                    </td>
                    <td className="py-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-primary-500 rounded-full transition-all duration-500"
                            style={{ width: `${batch.progress}%` }}
                          />
                        </div>
                        <span className="text-xs text-gray-400 w-10 text-right">
                          {Math.round(batch.progress)}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3 text-right">
                      <div className="flex justify-end gap-2">
                        {batch.status === 'pending' && (
                          <button
                            className="btn-primary text-xs flex items-center gap-1 px-2.5 py-1"
                            onClick={() => handleStart(batch.id)}
                          >
                            <Play className="w-3 h-3" />启动
                          </button>
                        )}
                        <button className="btn-secondary text-xs flex items-center gap-1 px-2.5 py-1">
                          <Eye className="w-3 h-3" />查看
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
