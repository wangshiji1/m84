import { useState } from 'react';
import { FileText, Plus, X, ExternalLink, Download } from 'lucide-react';
import { api } from '@/lib/api';
import { useSimulationStore } from '@/stores/simulationStore';
import type { Report } from '../../shared/types';

interface SectionOption {
  key: string;
  label: string;
}

const sections: SectionOption[] = [
  { key: 'summary', label: '计算摘要' },
  { key: 'flow', label: '流场分析' },
  { key: 'sediment', label: '泥沙分析' },
  { key: 'timeseries', label: '时间序列' },
  { key: 'boundary', label: '边界条件' },
  { key: 'terrain', label: '地形参数' },
];

export default function ReportCenter() {
  const { tasks } = useSimulationStore();
  const [reports, setReports] = useState<Report[]>([]);
  const [showDialog, setShowDialog] = useState(false);
  const [taskId, setTaskId] = useState('');
  const [title, setTitle] = useState('');
  const [selectedSections, setSelectedSections] = useState<string[]>(['summary']);

  const toggleSection = (key: string) => {
    setSelectedSections(prev =>
      prev.includes(key) ? prev.filter(s => s !== key) : [...prev, key]
    );
  };

  const handleGenerate = async () => {
    if (!taskId || !title.trim() || selectedSections.length === 0) return;
    try {
      const report = await api.reports.generate({
        taskId,
        title,
        sections: selectedSections,
        includeCharts: true,
        includeSummary: selectedSections.includes('summary'),
      });
      setReports(prev => [...prev, report]);
      setShowDialog(false);
      setTaskId('');
      setTitle('');
      setSelectedSections(['summary']);
    } catch {
      /* ignore */
    }
  };

  const handlePreview = (report: Report) => {
    const win = window.open('', '_blank');
    if (win) {
      win.document.write(report.htmlContent);
      win.document.close();
    }
  };

  const getTaskName = (tId: string) => {
    const task = tasks.find(t => t.id === tId);
    return task?.config.name ?? tId;
  };

  const formatTime = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="space-y-4 p-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">报告中心</h1>
          <p className="text-sm text-gray-500 mt-1">生成与管理水沙仿真分析报告</p>
        </div>
        <button className="btn-primary flex items-center gap-1.5" onClick={() => setShowDialog(true)}>
          <Plus className="w-4 h-4" />生成报告
        </button>
      </div>

      {showDialog && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-navy-900">生成报告</h2>
              <button onClick={() => setShowDialog(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="text-xs font-medium text-gray-500 mb-1 block">关联任务</label>
              <select className="w-full" value={taskId} onChange={e => setTaskId(e.target.value)}>
                <option value="">选择任务</option>
                {tasks.map(t => (
                  <option key={t.id} value={t.id}>{t.config.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-gray-500 mb-1 block">报告标题</label>
              <input
                type="text"
                className="w-full"
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="输入报告标题"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-gray-500 mb-2 block">报告章节</label>
              <div className="grid grid-cols-2 gap-2">
                {sections.map(s => (
                  <label
                    key={s.key}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer transition-all ${
                      selectedSections.includes(s.key)
                        ? 'border-primary-500 bg-primary-50 text-primary-700'
                        : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedSections.includes(s.key)}
                      onChange={() => toggleSection(s.key)}
                      className="accent-primary-500"
                    />
                    <span className="text-sm">{s.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button className="btn-secondary" onClick={() => setShowDialog(false)}>取消</button>
              <button className="btn-primary" onClick={handleGenerate}>生成</button>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h2 className="section-title">报告列表</h2>
        </div>
        <div className="card-body">
          {reports.length === 0 ? (
            <div className="text-center text-gray-400 text-sm py-12">暂无报告，点击上方按钮生成</div>
          ) : (
            <div className="space-y-3">
              {reports.map(report => (
                <div
                  key={report.id}
                  className="flex items-center justify-between p-4 rounded-xl border border-gray-100 hover:border-gray-200 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-primary-50 flex items-center justify-center">
                      <FileText className="w-5 h-5 text-primary-500" />
                    </div>
                    <div>
                      <div className="font-medium text-navy-900">{report.config.title}</div>
                      <div className="text-xs text-gray-400 mt-0.5">
                        {formatTime(report.createdAt)} · {getTaskName(report.taskId)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      className="btn-secondary text-xs flex items-center gap-1 px-2.5 py-1"
                      onClick={() => handlePreview(report)}
                    >
                      <ExternalLink className="w-3 h-3" />预览
                    </button>
                    <a
                      href={api.reports.download(report.id)}
                      className="btn-primary text-xs flex items-center gap-1 px-2.5 py-1 no-underline"
                      download
                    >
                      <Download className="w-3 h-3" />下载
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
