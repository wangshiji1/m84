import { Router, type Request, type Response } from 'express';
import * as templateService from '../services/templateService.js';

const router = Router();

router.get('/', (req: Request, res: Response): void => {
  const category = req.query.category as string | undefined;
  const templates = category
    ? templateService.getTemplatesByCategory(category)
    : templateService.getAllTemplates();
  res.json({ success: true, data: templates });
});

router.get('/:id', (req: Request, res: Response): void => {
  const template = templateService.getTemplate(req.params.id);
  if (!template) { res.status(404).json({ success: false, error: '模板不存在' }); return; }
  res.json({ success: true, data: template });
});

router.post('/', (req: Request, res: Response): void => {
  const { name, description, category, config } = req.body;
  if (!name || !category) { res.status(400).json({ success: false, error: '参数不完整' }); return; }
  const template = templateService.createTemplate(name, description || '', category, config || {});
  res.status(201).json({ success: true, data: template });
});

router.put('/:id', (req: Request, res: Response): void => {
  const { name, description, category, config } = req.body;
  const updated = templateService.updateTemplate(req.params.id, { name, description, category, config });
  if (!updated) { res.status(404).json({ success: false, error: '模板不存在或为内置模板' }); return; }
  res.json({ success: true, data: updated });
});

router.delete('/:id', (req: Request, res: Response): void => {
  const ok = templateService.deleteTemplate(req.params.id);
  if (!ok) { res.status(404).json({ success: false, error: '模板不存在或为内置模板' }); return; }
  res.json({ success: true });
});

export default router;
