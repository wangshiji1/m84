import { Router, type Request, type Response } from 'express';
import * as reportService from '../services/reportService.js';

const router = Router();

router.post('/generate', (req: Request, res: Response): void => {
  const report = reportService.generateReport(req.body);
  if (!report) { res.status(400).json({ success: false, error: '无法生成报告' }); return; }
  res.status(201).json({ success: true, data: report });
});

router.get('/:id', (req: Request, res: Response): void => {
  const report = reportService.getReport(req.params.id);
  if (!report) { res.status(404).json({ success: false, error: '报告不存在' }); return; }
  res.json({ success: true, data: report });
});

router.get('/:id/download', (req: Request, res: Response): void => {
  const report = reportService.getReport(req.params.id);
  if (!report) { res.status(404).json({ success: false, error: '报告不存在' }); return; }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="report-${report.id}.html"`);
  res.send(report.htmlContent);
});

export default router;
