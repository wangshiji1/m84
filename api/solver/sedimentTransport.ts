import type { BoundaryCondition, HydroSedimentConfig, SizeDistribution } from '../../shared/types.js';

const G = 9.81;
const RHO_W = 1000;
const RHO_S = 2650;
const POROSITY = 0.4;
const DRY_THRESHOLD = 1e-6;

function kinematicViscosity(temperature: number): number {
  return 1.79e-6 / (1 + 0.0337 * temperature + 0.000221 * temperature * temperature);
}

export interface SedimentState {
  rows: number;
  cols: number;
  dx: number;
  dy: number;
  C: number[][];
  bedChange: number[][];
  z: number[][];
  d50: number;
  settlingVelocity: number;
  temperature: number;
  nu: number;
  lastBedLoad: number[][];
}

function soulsbyWhitehouseSettlingVelocity(d: number, nu: number): number {
  const R = (RHO_S - RHO_W) / RHO_W;
  const Dstar = d * Math.pow(R * G / (nu * nu), 1.0 / 3.0);
  const ws = (nu / d) * (Math.sqrt(10.36 * 10.36 + 1.049 * Dstar * Dstar * Dstar) - 10.36);
  return Math.max(ws, 1e-10);
}

function hinderedSettlingVelocity(ws0: number, C: number): number {
  if (C <= 0) return ws0;
  const Cgel = 0.65;
  const n = 4.65 * Math.pow(RHO_S / RHO_W, -0.10);
  return ws0 * Math.pow(Math.max(1 - C / Cgel, 0.01), n);
}

function weightedD50(dist: SizeDistribution): number {
  let sumPd = 0;
  let sumP = 0;
  for (let i = 0; i < dist.diameters.length; i++) {
    sumPd += dist.diameters[i] * dist.percentages[i];
    sumP += dist.percentages[i];
  }
  return sumP > 0 ? sumPd / sumP : 0.0005;
}

export function createSedimentState(
  rows: number,
  cols: number,
  dx: number,
  z: number[][],
  hydroConfig: HydroSedimentConfig
): SedimentState {
  const C: number[][] = [];
  const bedChange: number[][] = [];
  const lastBedLoad: number[][] = [];
  for (let i = 0; i < rows; i++) {
    C[i] = new Array(cols).fill(0);
    bedChange[i] = new Array(cols).fill(0);
    lastBedLoad[i] = new Array(cols).fill(0);
  }
  const d50 = weightedD50(hydroConfig.sedimentSizeDistribution);
  const temperature = hydroConfig.waterTemperature || 15;
  const nu = kinematicViscosity(temperature);
  const ws = soulsbyWhitehouseSettlingVelocity(d50, nu);
  return { rows, cols, dx, dy: dx, C, bedChange, z: z.map(r => [...r]), d50, settlingVelocity: ws, temperature, nu, lastBedLoad };
}

function carryingCapacity(h: number, u: number, v: number, ws: number, nu: number, d50: number): number {
  const speed = Math.sqrt(u * u + v * v);
  if (h < DRY_THRESHOLD || speed < 1e-8 || ws < 1e-10) return 0;
  const R = (RHO_S - RHO_W) / RHO_W;
  const Dstar = d50 * Math.pow(R * G / (nu * nu), 1.0 / 3.0);
  const tauStar = RHO_W * G * 0.025 * 0.025 * speed * speed / (Math.pow(Math.max(h, DRY_THRESHOLD), 1.0 / 3.0) * RHO_W * R * G * d50);
  const tauCr = 0.047;
  if (tauStar <= tauCr) return 0;
  const Cstar = 0.015 * (tauStar / tauCr - 1) * speed * h / (ws * h);
  return Math.min(Math.max(Cstar, 0), 0.4);
}

function bedLoadMPM(h: number, u: number, v: number, d: number): { qx: number; qy: number } {
  if (h < DRY_THRESHOLD) return { qx: 0, qy: 0 };
  const R = (RHO_S - RHO_W) / RHO_W;
  const speed = Math.sqrt(u * u + v * v);
  const cf = G * 0.025 * 0.025 / Math.pow(Math.max(h, DRY_THRESHOLD), 1.0 / 3.0);
  const tau = RHO_W * cf * speed * speed;
  const tauStar = tau / (RHO_W * R * G * d);
  const tauCritical = 0.047;
  if (tauStar <= tauCritical) return { qx: 0, qy: 0 };
  const excess = tauStar - tauCritical;
  const qb = 8 * Math.pow(excess, 1.5) * Math.sqrt(R * G * d * d * d);
  if (speed < 1e-10) return { qx: 0, qy: 0 };
  return { qx: qb * u / speed, qy: qb * v / speed };
}

function elderDiffusion(h: number, u: number, v: number): number {
  const speed = Math.sqrt(u * u + v * v);
  const kappa = 0.41;
  const uStar = Math.sqrt(G * 0.025 * 0.025 * speed * speed / Math.pow(Math.max(h, DRY_THRESHOLD), 1.0 / 3.0));
  return 5.93 * kappa * uStar * Math.max(h, DRY_THRESHOLD) / 6.0 + 0.23 * kappa * uStar * Math.max(h, DRY_THRESHOLD);
}

function interpolateTS(series: { time: number; value: number }[], t: number): number {
  if (series.length === 0) return 0;
  if (series.length === 1) return series[0].value;
  if (t <= series[0].time) return series[0].value;
  if (t >= series[series.length - 1].time) return series[series.length - 1].value;
  for (let k = 0; k < series.length - 1; k++) {
    if (t >= series[k].time && t <= series[k + 1].time) {
      const ratio = (t - series[k].time) / (series[k + 1].time - series[k].time);
      return series[k].value + ratio * (series[k + 1].value - series[k].value);
    }
  }
  return series[series.length - 1].value;
}

export function computeSedimentCFL(
  state: SedimentState,
  h: number[][],
  u: number[][],
  v: number[][]
): number {
  let maxDt = Infinity;
  for (let i = 1; i < state.rows - 1; i++) {
    for (let j = 1; j < state.cols - 1; j++) {
      const hi = Math.max(h[i][j], DRY_THRESHOLD);
      if (hi < DRY_THRESHOLD) continue;
      const speed = Math.sqrt(u[i][j] * u[i][j] + v[i][j] * v[i][j]);
      const advDt = 0.5 * Math.min(state.dx, state.dy) / (speed + 1e-10);
      const wsEff = hinderedSettlingVelocity(state.settlingVelocity, state.C[i][j]);
      const srcDt = hi / (wsEff + 1e-10) * 0.25;
      maxDt = Math.min(maxDt, advDt, srcDt);
    }
  }
  return Math.max(maxDt, 1e-6);
}

export function checkNaN(state: SedimentState): boolean {
  for (let i = 0; i < Math.min(state.rows, 5); i++) {
    for (let j = 0; j < Math.min(state.cols, 5); j++) {
      if (!isFinite(state.C[i][j])) return true;
    }
  }
  return false;
}

export function stepSediment(
  state: SedimentState,
  h: number[][],
  u: number[][],
  v: number[][],
  dt: number,
  boundary: BoundaryCondition,
  hydroConfig: HydroSedimentConfig,
  time: number
): void {
  const { rows, cols, dx, dy, C, settlingVelocity: ws0, d50, nu } = state;
  const newC: number[][] = [];
  for (let i = 0; i < rows; i++) {
    newC[i] = new Array(cols).fill(0);
  }
  const upstreamSed = interpolateTS(boundary.sedimentBoundary.upstream, time);
  const downstreamSed = interpolateTS(boundary.sedimentBoundary.downstream, time);
  for (let i = 1; i < rows - 1; i++) {
    for (let j = 1; j < cols - 1; j++) {
      const hi = Math.max(h[i][j], DRY_THRESHOLD);
      const ui = u[i][j];
      const vi = v[i][j];
      const Ci = C[i][j];
      if (hi < DRY_THRESHOLD * 10) {
        newC[i][j] = Ci;
        continue;
      }
      const upC = h[i][j - 1] > DRY_THRESHOLD ? C[i][j - 1] : Ci;
      const umC = h[i][j + 1] > DRY_THRESHOLD ? C[i][j + 1] : Ci;
      const vpC = h[i - 1][j] > DRY_THRESHOLD ? C[i - 1][j] : Ci;
      const vmC = h[i + 1][j] > DRY_THRESHOLD ? C[i + 1][j] : Ci;
      let advection = 0;
      if (ui > 0) {
        advection += ui * (Ci - upC) / dx;
      } else {
        advection += ui * (umC - Ci) / dx;
      }
      if (vi > 0) {
        advection += vi * (Ci - vpC) / dy;
      } else {
        advection += vi * (vmC - Ci) / dy;
      }
      const Dh = elderDiffusion(hi, ui, vi);
      const d2Cdx2 = (upC - 2 * Ci + umC) / (dx * dx);
      const d2Cdy2 = (vpC - 2 * Ci + vmC) / (dy * dy);
      const diffusion = Dh * (d2Cdx2 + d2Cdy2);
      const Cstar = carryingCapacity(hi, ui, vi, ws0, nu, d50);
      const wsEff = hinderedSettlingVelocity(ws0, Ci);
      const erosionRate = 0.01;
      const depositionRate = 1.0;
      let rate: number;
      if (Cstar > Ci) {
        rate = erosionRate * wsEff / hi;
      } else {
        rate = depositionRate * wsEff / hi;
      }
      const explicitPart = Ci + dt * (-advection + diffusion + rate * Cstar);
      const denom = 1.0 + dt * rate;
      newC[i][j] = explicitPart / denom;
      newC[i][j] = Math.max(0, Math.min(newC[i][j], 0.4));
      if (!isFinite(newC[i][j])) {
        newC[i][j] = Math.max(0, Math.min(Ci, 0.4));
      }
    }
  }
  for (let i = 0; i < rows; i++) {
    newC[i][0] = upstreamSed;
    newC[i][cols - 1] = downstreamSed > 0 ? downstreamSed : newC[i][cols - 2] || 0;
  }
  for (let j = 0; j < cols; j++) {
    newC[0][j] = newC[1][j];
    newC[rows - 1][j] = newC[rows - 2][j];
  }
  const dZdt: number[][] = [];
  const bedLoad: number[][] = [];
  for (let i = 0; i < rows; i++) {
    dZdt[i] = new Array(cols).fill(0);
    bedLoad[i] = new Array(cols).fill(0);
  }
  for (let i = 1; i < rows - 1; i++) {
    for (let j = 1; j < cols - 1; j++) {
      const hi = Math.max(h[i][j], DRY_THRESHOLD);
      if (hi < DRY_THRESHOLD * 10) continue;
      const ui = u[i][j];
      const vi = v[i][j];
      const wsEff = hinderedSettlingVelocity(ws0, newC[i][j]);
      const Cstar = carryingCapacity(hi, ui, vi, ws0, nu, d50);
      const EminusD = wsEff * (Cstar - newC[i][j]);
      const qb = bedLoadMPM(hi, ui, vi, d50);
      bedLoad[i][j] = Math.sqrt(qb.qx * qb.qx + qb.qy * qb.qy);
      const dQbdx = (qb.qx - bedLoadMPM(Math.max(h[i][j - 1], DRY_THRESHOLD), u[i][j - 1], v[i][j - 1], d50).qx) / dx;
      const dQbdy = (qb.qy - bedLoadMPM(Math.max(h[i - 1][j], DRY_THRESHOLD), u[i - 1][j], v[i - 1][j], d50).qy) / dy;
      dZdt[i][j] = (1.0 / (1.0 - POROSITY)) * (EminusD / RHO_S * RHO_W + dQbdx + dQbdy);
      if (!isFinite(dZdt[i][j])) dZdt[i][j] = 0;
    }
  }
  const maxBedChange = 0.01 * dt;
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      state.C[i][j] = newC[i][j];
      const limitedDz = Math.max(-maxBedChange, Math.min(dZdt[i][j] * dt, maxBedChange));
      state.bedChange[i][j] += limitedDz;
      state.z[i][j] += limitedDz;
      state.lastBedLoad[i][j] = bedLoad[i][j];
    }
  }
}

export function extractSedimentResult(
  state: SedimentState,
  time: number
): { suspendedConcentration: number[][]; bedLoadTransport: number[][]; bedElevationChange: number[][] } {
  const suspendedConcentration = state.C.map(row => [...row]);
  const bedElevationChange = state.bedChange.map(row => [...row]);
  const bedLoadTransport = state.lastBedLoad.map(row => [...row]);
  return { suspendedConcentration, bedLoadTransport, bedElevationChange };
}
