import { randomUUID } from 'crypto';
import type { SimulationTemplate, SimulationConfig, WorkMode } from '../../shared/types.js';

const DEFAULT_TEMPLATES: SimulationTemplate[] = [
  { id: "built-in-1", name: "弯曲河道", description: "典型弯曲河段，含天然河槽断面形态", category: "river", config: {}, createdAt: new Date().toISOString(), isBuiltIn: true },
  { id: "built-in-2", name: "冲积平原", description: "宽浅型冲积河道，床沙级配较细", category: "river", config: {}, createdAt: new Date().toISOString(), isBuiltIn: true },
  { id: "built-in-3", name: "20年一遇洪水", description: "汛期典型洪水过程，含沙量较高", category: "flood", config: { workMode: "flood" as WorkMode }, createdAt: new Date().toISOString(), isBuiltIn: true },
  { id: "built-in-4", name: "水库泄洪", description: "高流速大流量泄洪工况", category: "flood", config: { workMode: "flood_release" as WorkMode }, createdAt: new Date().toISOString(), isBuiltIn: true },
];

const userTemplates = new Map<string, SimulationTemplate>();

function mergeBuiltInAndUser(): SimulationTemplate[] {
  const result: SimulationTemplate[] = [];
  for (const t of DEFAULT_TEMPLATES) result.push(t);
  for (const t of userTemplates.values()) result.push(t);
  return result;
}

export function getAllTemplates(): SimulationTemplate[] {
  return mergeBuiltInAndUser();
}

export function getTemplatesByCategory(category?: string): SimulationTemplate[] {
  const all = mergeBuiltInAndUser();
  if (!category) return all;
  return all.filter(t => t.category === category);
}

export function getTemplate(id: string): SimulationTemplate | undefined {
  const builtIn = DEFAULT_TEMPLATES.find(t => t.id === id);
  if (builtIn) return builtIn;
  return userTemplates.get(id);
}

export function createTemplate(
  name: string,
  description: string,
  category: SimulationTemplate['category'],
  config: Partial<SimulationConfig>
): SimulationTemplate {
  const id = randomUUID();
  const template: SimulationTemplate = {
    id,
    name,
    description,
    category,
    config: JSON.parse(JSON.stringify(config)),
    createdAt: new Date().toISOString(),
    isBuiltIn: false,
  };
  userTemplates.set(id, template);
  return template;
}

export function updateTemplate(id: string, updates: Partial<Omit<SimulationTemplate, 'id' | 'createdAt' | 'isBuiltIn'>>): SimulationTemplate | null {
  const template = userTemplates.get(id);
  if (!template) return null;
  const updated = { ...template, ...updates };
  userTemplates.set(id, updated);
  return updated;
}

export function deleteTemplate(id: string): boolean {
  return userTemplates.delete(id);
}

export function applyTemplateToConfig(
  template: SimulationTemplate,
  baseConfig: SimulationConfig
): SimulationConfig {
  const result: SimulationConfig = JSON.parse(JSON.stringify(baseConfig));
  const tc = template.config;
  if (tc.name) result.name = tc.name + ' - ' + result.name;
  if (tc.workMode) result.workMode = tc.workMode;
  if (tc.terrain) {
    if (tc.terrain.gridRows) result.terrain.gridRows = tc.terrain.gridRows;
    if (tc.terrain.gridCols) result.terrain.gridCols = tc.terrain.gridCols;
    if (tc.terrain.cellSize) result.terrain.cellSize = tc.terrain.cellSize;
  }
  if (tc.hydroSediment) {
    if (tc.hydroSediment.inflowHydrograph) result.hydroSediment.inflowHydrograph = JSON.parse(JSON.stringify(tc.hydroSediment.inflowHydrograph));
    if (tc.hydroSediment.sedimentConcentration) result.hydroSediment.sedimentConcentration = JSON.parse(JSON.stringify(tc.hydroSediment.sedimentConcentration));
    if (tc.hydroSediment.sedimentSizeDistribution) result.hydroSediment.sedimentSizeDistribution = JSON.parse(JSON.stringify(tc.hydroSediment.sedimentSizeDistribution));
    if (tc.hydroSediment.waterTemperature !== undefined) result.hydroSediment.waterTemperature = tc.hydroSediment.waterTemperature;
  }
  if (tc.computation) {
    if (tc.computation.timeStep !== undefined) result.computation.timeStep = tc.computation.timeStep;
    if (tc.computation.totalDuration !== undefined) result.computation.totalDuration = tc.computation.totalDuration;
    if (tc.computation.convergenceTolerance !== undefined) result.computation.convergenceTolerance = tc.computation.convergenceTolerance;
    if (tc.computation.maxIterations !== undefined) result.computation.maxIterations = tc.computation.maxIterations;
    if (tc.computation.parallelThreads !== undefined) result.computation.parallelThreads = tc.computation.parallelThreads;
  }
  return result;
}
