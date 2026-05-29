import { Router, type Request, type Response } from 'express';
import * as simService from '../services/simulationService.js';

const router = Router();

router.post('/', (req: Request, res: Response): void => {
  const task = simService.createTask(req.body);
  res.status(201).json({ success: true, data: task });
});

router.get('/', (_req: Request, res: Response): void => {
  const tasks = simService.getAllTasks();
  res.json({ success: true, data: tasks });
});

router.get('/:id', (req: Request, res: Response): void => {
  const task = simService.getTask(req.params.id);
  if (!task) { res.status(404).json({ success: false, error: '任务不存在' }); return; }
  res.json({ success: true, data: task });
});

router.post('/:id/start', (req: Request, res: Response): void => {
  const task = simService.startTask(req.params.id);
  if (!task) { res.status(400).json({ success: false, error: '无法启动任务' }); return; }
  res.json({ success: true, data: task });
});

router.post('/:id/pause', (req: Request, res: Response): void => {
  const task = simService.pauseTask(req.params.id);
  if (!task) { res.status(400).json({ success: false, error: '无法暂停任务' }); return; }
  res.json({ success: true, data: task });
});

router.post('/:id/resume', (req: Request, res: Response): void => {
  const task = simService.resumeTask(req.params.id);
  if (!task) { res.status(400).json({ success: false, error: '无法恢复任务' }); return; }
  res.json({ success: true, data: task });
});

router.post('/:id/stop', (req: Request, res: Response): void => {
  const task = simService.stopTask(req.params.id);
  if (!task) { res.status(400).json({ success: false, error: '无法停止任务' }); return; }
  res.json({ success: true, data: task });
});

router.get('/:id/progress', (req: Request, res: Response): void => {
  const task = simService.getTask(req.params.id);
  if (!task) { res.status(404).json({ success: false, error: '任务不存在' }); return; }
  const engineInfo = simService.getEngineInfo(req.params.id);
  res.json({ success: true, data: { progress: task.progress, status: task.status, currentStep: task.currentStep, totalSteps: task.totalSteps, errorMessage: task.errorMessage, divergenceCount: engineInfo?.divergenceCount || 0, lastError: engineInfo?.lastError || null } });
});

router.get('/:id/convergence', (req: Request, res: Response): void => {
  const data = simService.getConvergence(req.params.id);
  res.json({ success: true, data });
});

router.get('/:id/results', (req: Request, res: Response): void => {
  const result = simService.getFullResult(req.params.id);
  if (!result) { res.status(404).json({ success: false, error: '结果不存在' }); return; }
  res.json({ success: true, data: result });
});

router.get('/:id/results/flow', (req: Request, res: Response): void => {
  const result = simService.getFlowResult(req.params.id);
  if (!result) { res.status(404).json({ success: false, error: '流场数据不存在' }); return; }
  res.json({ success: true, data: result });
});

router.get('/:id/results/sediment', (req: Request, res: Response): void => {
  const result = simService.getSedimentResult(req.params.id);
  if (!result) { res.status(404).json({ success: false, error: '泥沙数据不存在' }); return; }
  res.json({ success: true, data: result });
});

router.get('/:id/results/timeseries', (req: Request, res: Response): void => {
  const data = simService.getTimeSeries(req.params.id);
  res.json({ success: true, data });
});

router.delete('/:id', (req: Request, res: Response): void => {
  const ok = simService.deleteTask(req.params.id);
  if (!ok) { res.status(404).json({ success: false, error: '任务不存在' }); return; }
  res.json({ success: true });
});

export default router;
