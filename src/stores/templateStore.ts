import { create } from 'zustand';
import type { SimulationTemplate, SimulationConfig } from '../../shared/types';
import { api } from '../lib/api';

interface TemplateState {
  templates: SimulationTemplate[];
  loading: boolean;
  error: string | null;

  fetchTemplates: (category?: string) => Promise<void>;
  createTemplate: (name: string, description: string, category: SimulationTemplate['category'], config: Partial<SimulationConfig>) => Promise<SimulationTemplate | null>;
  deleteTemplate: (id: string) => Promise<boolean>;
  applyTemplate: (template: SimulationTemplate, currentConfig: SimulationConfig) => SimulationConfig;
}

export const useTemplateStore = create<TemplateState>((set, get) => ({
  templates: [],
  loading: false,
  error: null,

  fetchTemplates: async (category) => {
    try {
      set({ loading: true });
      const templates = await api.templates.list(category);
      set({ templates, loading: false, error: null });
    } catch (e: any) {
      set({ error: e.message, loading: false });
    }
  },

  createTemplate: async (name, description, category, config) => {
    try {
      set({ loading: true });
      const template = await api.templates.create({ name, description, category, config });
      set(s => ({ templates: [...s.templates, template], loading: false }));
      return template;
    } catch (e: any) {
      set({ error: e.message, loading: false });
      return null;
    }
  },

  deleteTemplate: async (id) => {
    try {
      await api.templates.delete(id);
      set(s => ({ templates: s.templates.filter(t => t.id !== id) }));
      return true;
    } catch (e: any) {
      set({ error: e.message });
      return false;
    }
  },

  applyTemplate: (template, currentConfig) => {
    const result: SimulationConfig = JSON.parse(JSON.stringify(currentConfig));
    const tc = template.config;
    if (tc.name) result.name = tc.name;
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
  },
}));
