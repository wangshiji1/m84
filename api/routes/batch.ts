import { Router, type Request, type Response } from 'express';
import * as batchService from '../services/batchService.js';

const router = Router();

router.post('/', (req: Request, res: Response): void => {
  const { name, configs } = req.body;
  if (!name || !configs || !Array.isArray(configs)) {
    res.status(400).json({ success: false, error: '参数不完整' });
    return;
  }
  const batch = batchService.createBatch(name, configs);
  res.status(201).json({ success: true, data: batch });
});

router.get('/:id', (req: Request, res: Response): void => {
  const batch = batchService.getBatch(req.params.id);
  if (!batch) { res.status(404).json({ success: false, error: '批量任务不存在' }); return; }
  const progress = batchService.getBatchProgress(req.params.id);
  res.json({ success: true, data: { ...batch, ...progress } });
});

router.post('/:id/start', (req: Request, res: Response): void => {
  const batch = batchService.startBatch(req.params.id);
  if (!batch) { res.status(400).json({ success: false, error: '无法启动批量任务' }); return; }
  res.json({ success: true, data: batch });
});

router.post('/:id/stop', (req: Request, res: Response): void => {
  const batch = batchService.stopBatch(req.params.id);
  if (!batch) { res.status(400).json({ success: false, error: '无法停止批量任务' }); return; }
  res.json({ success: true, data: batch });
});

export default router;
