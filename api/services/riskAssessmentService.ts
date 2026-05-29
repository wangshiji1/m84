import type {
  RiskAssessment,
  RiskArea,
  FlowFieldResult,
  SedimentResult,
  SimulationConfig,
} from '../../shared/types.js';

const VELOCITY_HIGH_THRESHOLD = 5.0;
const VELOCITY_MEDIUM_THRESHOLD = 3.0;
const EROSION_HIGH_THRESHOLD = 0.5;
const EROSION_MEDIUM_THRESHOLD = 0.15;
const DEPOSITION_HIGH_THRESHOLD = 0.8;
const DEPOSITION_MEDIUM_THRESHOLD = 0.3;

function getVelocityRiskLevel(velocity: number): RiskArea['riskLevel'] | null {
  if (velocity >= VELOCITY_HIGH_THRESHOLD) return 'high';
  if (velocity >= VELOCITY_MEDIUM_THRESHOLD) return 'medium';
  if (velocity >= 2.0) return 'low';
  return null;
}

function getErosionRiskLevel(bedChange: number): RiskArea['riskLevel'] | null {
  if (bedChange <= -EROSION_HIGH_THRESHOLD) return 'high';
  if (bedChange <= -EROSION_MEDIUM_THRESHOLD) return 'medium';
  if (bedChange <= -0.05) return 'low';
  return null;
}

function getDepositionRiskLevel(bedChange: number): RiskArea['riskLevel'] | null {
  if (bedChange >= DEPOSITION_HIGH_THRESHOLD) return 'high';
  if (bedChange >= DEPOSITION_MEDIUM_THRESHOLD) return 'medium';
  if (bedChange >= 0.1) return 'low';
  return null;
}

export function assessRisk(
  flow: FlowFieldResult,
  sediment: SedimentResult,
  config: SimulationConfig
): RiskAssessment {
  const highRiskAreas: RiskArea[] = [];
  const mediumRiskAreas: RiskArea[] = [];
  const lowRiskAreas: RiskArea[] = [];
  let maxErosion = 0;
  let maxDeposition = 0;
  let maxVel = 0;
  let maxVelI = 0;
  let maxVelJ = 0;

  const rows = flow.velocityU.length;
  const cols = flow.velocityU[0]?.length || 0;

  for (let i = 1; i < rows - 1; i++) {
    for (let j = 1; j < cols - 1; j++) {
      const u = flow.velocityU[i][j];
      const v = flow.velocityV[i][j];
      const speed = Math.sqrt(u * u + v * v);
      const bedChange = sediment.bedElevationChange[i][j];

      if (speed > maxVel) {
        maxVel = speed;
        maxVelI = i;
        maxVelJ = j;
      }

      if (bedChange < maxErosion) maxErosion = bedChange;
      if (bedChange > maxDeposition) maxDeposition = bedChange;

      const velLevel = getVelocityRiskLevel(speed);
      if (velLevel) {
        const area: RiskArea = { i, j, riskLevel: velLevel, riskType: 'velocity', value: speed };
        if (velLevel === 'high') highRiskAreas.push(area);
        else if (velLevel === 'medium') mediumRiskAreas.push(area);
        else lowRiskAreas.push(area);
      }

      if (bedChange < 0) {
        const erosionLevel = getErosionRiskLevel(bedChange);
        if (erosionLevel) {
          const area: RiskArea = { i, j, riskLevel: erosionLevel, riskType: 'erosion', value: Math.abs(bedChange) };
          if (erosionLevel === 'high') highRiskAreas.push(area);
          else if (erosionLevel === 'medium') mediumRiskAreas.push(area);
          else lowRiskAreas.push(area);
        }
      } else if (bedChange > 0) {
        const depLevel = getDepositionRiskLevel(bedChange);
        if (depLevel) {
          const area: RiskArea = { i, j, riskLevel: depLevel, riskType: 'deposition', value: bedChange };
          if (depLevel === 'high') highRiskAreas.push(area);
          else if (depLevel === 'medium') mediumRiskAreas.push(area);
          else lowRiskAreas.push(area);
        }
      }
    }
  }

  let overallRisk: RiskAssessment['overallRisk'] = 'safe';
  if (highRiskAreas.length > 0) overallRisk = 'danger';
  else if (mediumRiskAreas.length > 0) overallRisk = 'caution';

  if (highRiskAreas.length > 50) {
    highRiskAreas.sort((a, b) => {
      const scoreA = a.riskLevel === 'high' ? 10 : a.riskLevel === 'medium' ? 5 : 1;
      const scoreB = b.riskLevel === 'high' ? 10 : b.riskLevel === 'medium' ? 5 : 1;
      return (scoreB * b.value) - (scoreA * a.value);
    });
    highRiskAreas.splice(50);
  }
  if (mediumRiskAreas.length > 100) mediumRiskAreas.splice(100);

  return {
    overallRisk,
    highRiskAreas,
    mediumRiskAreas,
    lowRiskAreas,
    maxErosion,
    maxDeposition,
    maxVelocityZone: { i: maxVelI, j: maxVelJ, value: maxVel },
  };
}

export function getRiskThresholds() {
  return {
    velocity: { high: VELOCITY_HIGH_THRESHOLD, medium: VELOCITY_MEDIUM_THRESHOLD },
    erosion: { high: EROSION_HIGH_THRESHOLD, medium: EROSION_MEDIUM_THRESHOLD },
    deposition: { high: DEPOSITION_HIGH_THRESHOLD, medium: DEPOSITION_MEDIUM_THRESHOLD },
  };
}

export function getRiskColor(type: RiskArea['riskType'], level: RiskArea['riskLevel']): string {
  if (level === 'high') {
    if (type === 'velocity') return '#dc2626';
    if (type === 'erosion') return '#ea580c';
    return '#7c3aed';
  }
  if (level === 'medium') {
    if (type === 'velocity') return '#f59e0b';
    if (type === 'erosion') return '#fb923c';
    return '#a78bfa';
  }
  if (type === 'velocity') return '#fcd34d';
  if (type === 'erosion') return '#fdba74';
  return '#c4b5fd';
}
