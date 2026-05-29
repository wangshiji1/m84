import { Router, type Request, type Response } from 'express';
import * as riskService from '../services/riskAssessmentService.js';
import * as simService from '../services/simulationService.js';

const router = Router();

router.get('/thresholds', (_req: Request, res: Response): void => {
  res.json({ success: true, data: riskService.getRiskThresholds() });
});

router.get('/task/:taskId', (req: Request, res: Response): void => {
  const task = simService.getTask(req.params.taskId);
  if (!task) { res.status(404).json({ success: false, error: '任务不存在' }); return; }
  const flow = simService.getFlowResult(req.params.taskId);
  const sediment = simService.getSedimentResult(req.params.taskId);
  if (!flow || !sediment) { res.status(400).json({ success: false, error: '结果数据不可用' }); return; }
  const assessment = riskService.assessRisk(flow, sediment, task.config);
  res.json({ success: true, data: assessment });
});

export default router;
