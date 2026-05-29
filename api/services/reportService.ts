import { randomUUID } from 'crypto';
import type { Report, ReportConfig, SimulationSummary } from '../../shared/types.js';
import * as simService from './simulationService.js';

const reports = new Map<string, Report>();

export function generateReport(config: ReportConfig): Report | null {
  const summary = simService.getSummary(config.taskId);
  const flowResult = simService.getFlowResult(config.taskId);
  const sedResult = simService.getSedimentResult(config.taskId);
  const timeSeries = simService.getTimeSeries(config.taskId);
  const task = simService.getTask(config.taskId);

  if (!task) return null;

  const id = randomUUID();
  const now = new Date().toISOString();

  const sectionHtml: string[] = [];

  if (config.includeSummary || config.sections.includes('summary')) {
    sectionHtml.push(generateSummarySection(summary, task.config.name));
  }
  if (config.sections.includes('flow')) {
    sectionHtml.push(generateFlowSection(flowResult, summary));
  }
  if (config.sections.includes('sediment')) {
    sectionHtml.push(generateSedimentSection(sedResult, summary));
  }
  if (config.sections.includes('timeseries')) {
    sectionHtml.push(generateTimeSeriesSection(timeSeries));
  }
  if (config.sections.includes('boundary')) {
    sectionHtml.push(generateBoundarySection(task.config));
  }
  if (config.sections.includes('terrain')) {
    sectionHtml.push(generateTerrainSection(task.config));
  }

  const htmlContent = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<title>${config.title}</title>
<style>
  body { font-family: "Noto Sans SC", sans-serif; max-width: 900px; margin: 0 auto; padding: 40px; color: #1a1a2e; }
  h1 { color: #0A2540; border-bottom: 3px solid #00D4AA; padding-bottom: 12px; }
  h2 { color: #0A2540; margin-top: 32px; border-left: 4px solid #00D4AA; padding-left: 12px; }
  table { width: 100%; border-collapse: collapse; margin: 16px 0; }
  th, td { border: 1px solid #ddd; padding: 8px 12px; text-align: left; }
  th { background: #0A2540; color: white; }
  tr:nth-child(even) { background: #f7f9fc; }
  .summary-card { background: linear-gradient(135deg, #0A2540, #162d50); color: white; padding: 24px; border-radius: 12px; margin: 16px 0; }
  .summary-card .value { font-size: 28px; font-weight: bold; color: #00D4AA; }
  .summary-card .label { font-size: 14px; opacity: 0.8; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px; }
  .meta { color: #666; font-size: 14px; margin-bottom: 24px; }
</style>
</head>
<body>
<h1>${config.title}</h1>
<div class="meta">报告生成时间：${now} | 仿真方案：${task.config.name} | 工况：${task.config.workMode === 'flood' ? '汛期工况' : '常规工况'}</div>
${sectionHtml.join('\n')}
</body>
</html>`;

  const report: Report = { id, config, htmlContent, createdAt: now, taskId: config.taskId };
  reports.set(id, report);
  return report;
}

function generateSummarySection(summary: SimulationSummary | null, name: string): string {
  if (!summary) return '<h2>计算摘要</h2><p>暂无数据</p>';
  return `
<h2>计算摘要</h2>
<div class="grid">
  <div class="summary-card"><div class="label">最大流速</div><div class="value">${summary.maxVelocity.toFixed(3)} m/s</div></div>
  <div class="summary-card"><div class="label">最高水位</div><div class="value">${summary.maxWaterLevel.toFixed(3)} m</div></div>
  <div class="summary-card"><div class="label">最大含沙量</div><div class="value">${summary.maxConcentration.toFixed(4)} kg/m³</div></div>
  <div class="summary-card"><div class="label">总输沙量</div><div class="value">${summary.totalSedimentTransport.toFixed(2)} kg</div></div>
</div>
<table>
  <tr><th>指标</th><th>数值</th></tr>
  <tr><td>最大流速</td><td>${summary.maxVelocity.toFixed(4)} m/s</td></tr>
  <tr><td>最高水位</td><td>${summary.maxWaterLevel.toFixed(4)} m</td></tr>
  <tr><td>最大含沙量</td><td>${summary.maxConcentration.toFixed(6)} kg/m³</td></tr>
  <tr><td>总输沙量</td><td>${summary.totalSedimentTransport.toFixed(4)} kg</td></tr>
  <tr><td>床面冲刷深度</td><td>${summary.bedChangeRange[0].toFixed(4)} m</td></tr>
  <tr><td>床面淤积厚度</td><td>${summary.bedChangeRange[1].toFixed(4)} m</td></tr>
</table>`;
}

function generateFlowSection(flowResult: any, summary: SimulationSummary | null): string {
  if (!flowResult) return '<h2>流场分析</h2><p>暂无数据</p>';
  return `
<h2>流场分析</h2>
<p>计算时刻：${flowResult.time.toFixed(1)} s</p>
<table>
  <tr><th>参数</th><th>最小值</th><th>最大值</th><th>平均值</th></tr>
  <tr><td>流速 (m/s)</td><td>-</td><td>${summary?.maxVelocity.toFixed(4) || '-'}</td><td>-</td></tr>
  <tr><td>水深 (m)</td><td>-</td><td>-</td><td>-</td></tr>
  <tr><td>水位 (m)</td><td>-</td><td>${summary?.maxWaterLevel.toFixed(4) || '-'}</td><td>-</td></tr>
</table>`;
}

function generateSedimentSection(sedResult: any, summary: SimulationSummary | null): string {
  if (!sedResult) return '<h2>泥沙分析</h2><p>暂无数据</p>';
  return `
<h2>泥沙分析</h2>
<p>计算时刻：${sedResult.time.toFixed(1)} s</p>
<table>
  <tr><th>参数</th><th>数值</th></tr>
  <tr><td>最大悬移质浓度</td><td>${summary?.maxConcentration.toFixed(6) || '-'} kg/m³</td></tr>
  <tr><td>总输沙量</td><td>${summary?.totalSedimentTransport.toFixed(4) || '-'} kg</td></tr>
  <tr><td>最大冲刷深度</td><td>${summary?.bedChangeRange[0].toFixed(4) || '-'} m</td></tr>
  <tr><td>最大淤积厚度</td><td>${summary?.bedChangeRange[1].toFixed(4) || '-'} m</td></tr>
</table>`;
}

function generateTimeSeriesSection(timeSeries: any[]): string {
  if (!timeSeries || timeSeries.length === 0) return '<h2>断面时间序列</h2><p>暂无数据</p>';
  let html = '<h2>断面时间序列</h2>';
  for (const ts of timeSeries) {
    html += `<h3>断面 ${ts.sectionId}</h3><table><tr><th>时间 (s)</th><th>水位 (m)</th><th>流速 (m/s)</th><th>含沙量 (kg/m³)</th></tr>`;
    const len = Math.min(ts.time.length, 10);
    const step = Math.max(1, Math.floor(ts.time.length / len));
    for (let i = 0; i < ts.time.length; i += step) {
      html += `<tr><td>${ts.time[i].toFixed(1)}</td><td>${ts.waterLevel[i].toFixed(4)}</td><td>${ts.velocity[i].toFixed(4)}</td><td>${ts.sedimentConcentration[i].toFixed(6)}</td></tr>`;
    }
    html += '</table>';
  }
  return html;
}

function generateBoundarySection(config: any): string {
  return `
<h2>边界条件</h2>
<table>
  <tr><th>参数</th><th>值</th></tr>
  <tr><td>上游边界类型</td><td>${config.boundary.upstreamType === 'discharge' ? '流量' : '水位'}</td></tr>
  <tr><td>下游边界类型</td><td>${config.boundary.downstreamType === 'water_level' ? '水位' : config.boundary.downstreamType === 'discharge' ? '流量' : '水位流量关系'}</td></tr>
</table>`;
}

function generateTerrainSection(config: any): string {
  return `
<h2>地形参数</h2>
<table>
  <tr><th>参数</th><th>值</th></tr>
  <tr><td>网格行数</td><td>${config.terrain.gridRows}</td></tr>
  <tr><td>网格列数</td><td>${config.terrain.gridCols}</td></tr>
  <tr><td>网格尺寸</td><td>${config.terrain.cellSize} m</td></tr>
  <tr><td>断面数量</td><td>${config.terrain.crossSections.length}</td></tr>
</table>`;
}

export function getReport(id: string): Report | undefined {
  return reports.get(id);
}
