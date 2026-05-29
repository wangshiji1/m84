import type { TerrainConfig, BoundaryCondition } from '../../shared/types.js';

const G = 9.81;
const CFL = 0.5;
const DRY_THRESHOLD = 1e-6;
const MANNING_N = 0.025;

export interface ShallowWaterState {
  rows: number;
  cols: number;
  dx: number;
  dy: number;
  h: number[][];
  hu: number[][];
  hv: number[][];
  z: number[][];
}

export function createInitialState(terrain: TerrainConfig, boundary?: BoundaryCondition): ShallowWaterState {
  const { gridRows, gridCols, cellSize, elevationData } = terrain;
  const h: number[][] = [];
  const hu: number[][] = [];
  const hv: number[][] = [];
  let initialWaterLevel = 0;
  let initialDischarge = 0;
  if (boundary) {
    if (boundary.downstreamType === 'water_level' && boundary.downstreamValue.length > 0) {
      initialWaterLevel = boundary.downstreamValue[0].value;
    } else if (boundary.upstreamType === 'water_level' && boundary.upstreamValue.length > 0) {
      initialWaterLevel = boundary.upstreamValue[0].value;
    }
    if (boundary.upstreamType === 'discharge' && boundary.upstreamValue.length > 0) {
      initialDischarge = boundary.upstreamValue[0].value;
    }
  }
  for (let i = 0; i < gridRows; i++) {
    h[i] = [];
    hu[i] = [];
    hv[i] = [];
    for (let j = 0; j < gridCols; j++) {
      if (initialWaterLevel > 0) {
        h[i][j] = Math.max(initialWaterLevel - elevationData[i][j], DRY_THRESHOLD);
      } else {
        const minDepth = findChannelDepth(elevationData, i, gridRows);
        h[i][j] = Math.max(minDepth, DRY_THRESHOLD);
      }
      if (initialDischarge > 0 && h[i][j] > DRY_THRESHOLD) {
        const qPerRow = initialDischarge / gridRows;
        const uInit = qPerRow / (h[i][j] * cellSize);
        hu[i][j] = h[i][j] * uInit;
      } else {
        hu[i][j] = 0;
      }
      hv[i][j] = 0;
    }
  }
  const z = elevationData.map(row => [...row]);
  return { rows: gridRows, cols: gridCols, dx: cellSize, dy: cellSize, h, hu, hv, z };
}

function findChannelDepth(elevationData: number[][], row: number, totalRows: number): number {
  const centerRow = Math.floor(totalRows / 2);
  const distFromCenter = Math.abs(row - centerRow);
  const maxDist = totalRows / 2;
  if (distFromCenter < maxDist * 0.4) return 2.0;
  if (distFromCenter < maxDist * 0.6) return 1.0;
  return 0.5;
}

function computeMaxWaveSpeed(state: ShallowWaterState): number {
  let maxSpeed = 0;
  for (let i = 0; i < state.rows; i++) {
    for (let j = 0; j < state.cols; j++) {
      const hi = Math.max(state.h[i][j], DRY_THRESHOLD);
      const u = state.hu[i][j] / hi;
      const v = state.hv[i][j] / hi;
      const c = Math.sqrt(G * hi);
      maxSpeed = Math.max(maxSpeed, Math.abs(u) + c, Math.abs(v) + c);
    }
  }
  return Math.max(maxSpeed, 1e-10);
}

export function computeTimeStep(state: ShallowWaterState): number {
  const maxSpeed = computeMaxWaveSpeed(state);
  return CFL * Math.min(state.dx, state.dy) / maxSpeed;
}

interface ConservedVar {
  h: number;
  hu: number;
  hv: number;
}

function roeFluxX(left: ConservedVar, right: ConservedVar): { fh: number; fhu: number; fhv: number } {
  const hl = Math.max(left.h, DRY_THRESHOLD);
  const hr = Math.max(right.h, DRY_THRESHOLD);
  const ul = left.hu / hl;
  const vl = left.hv / hl;
  const ur = right.hu / hr;
  const vr = right.hv / hr;
  const cl = Math.sqrt(G * hl);
  const cr = Math.sqrt(G * hr);
  const sqrtHl = Math.sqrt(hl);
  const sqrtHr = Math.sqrt(hr);
  const denom = sqrtHl + sqrtHr;
  const uRoe = (sqrtHl * ul + sqrtHr * ur) / denom;
  const vRoe = (sqrtHl * vl + sqrtHr * vr) / denom;
  const cRoe = Math.sqrt(G * 0.5 * (hl + hr));
  const lam1 = Math.abs(uRoe - cRoe);
  const lam2 = Math.abs(uRoe);
  const lam3 = Math.abs(uRoe + cRoe);
  const eps = 0.1 * cRoe;
  const a1 = lam1 < eps ? (lam1 * lam1 + eps * eps) / (2 * eps) : lam1;
  const a2 = lam2 < eps ? (lam2 * lam2 + eps * eps) / (2 * eps) : lam2;
  const a3 = lam3 < eps ? (lam3 * lam3 + eps * eps) / (2 * eps) : lam3;
  const FLh = left.hu;
  const FLhu = left.hu * ul + 0.5 * G * left.h * left.h;
  const FLhv = left.hv * ul;
  const FRh = right.hu;
  const FRhu = right.hu * ur + 0.5 * G * right.h * right.h;
  const FRhv = right.hv * ur;
  const dh = right.h - left.h;
  const dhu = right.hu - left.hu;
  const dhv = right.hv - left.hv;
  const coeff1 = 0.5 * ((a3 - a2) * dh + (a3 - a1) * (dhu - uRoe * dh) / (2 * cRoe));
  const coeff2 = a2 * dhv - a2 * vRoe * dh;
  const coeff3 = 0.5 * ((a2 - a1) * dh + (a3 - a1) * (dhu - uRoe * dh) / (2 * cRoe));
  const fh = 0.5 * (FLh + FRh) - 0.5 * (coeff1 + coeff2 + coeff3);
  const fhu = 0.5 * (FLhu + FRhu) - 0.5 * (uRoe * coeff1 + vRoe * coeff2 + (uRoe + cRoe) * coeff3);
  const fhv = 0.5 * (FLhv + FRhv) - 0.5 * (vRoe * coeff1 + vRoe * coeff2 + vRoe * coeff3);
  return { fh, fhu, fhv };
}

function roeFluxY(bottom: ConservedVar, top: ConservedVar): { fh: number; fhu: number; fhv: number } {
  const hb = Math.max(bottom.h, DRY_THRESHOLD);
  const ht = Math.max(top.h, DRY_THRESHOLD);
  const ub = bottom.hu / hb;
  const vb = bottom.hv / hb;
  const ut = top.hu / ht;
  const vt = top.hv / ht;
  const cb = Math.sqrt(G * hb);
  const ct = Math.sqrt(G * ht);
  const sqrtHb = Math.sqrt(hb);
  const sqrtHt = Math.sqrt(ht);
  const denom = sqrtHb + sqrtHt;
  const uRoe = (sqrtHb * ub + sqrtHt * ut) / denom;
  const vRoe = (sqrtHb * vb + sqrtHt * vt) / denom;
  const cRoe = Math.sqrt(G * 0.5 * (hb + ht));
  const lam1 = Math.abs(vRoe - cRoe);
  const lam2 = Math.abs(vRoe);
  const lam3 = Math.abs(vRoe + cRoe);
  const eps = 0.1 * cRoe;
  const a1 = lam1 < eps ? (lam1 * lam1 + eps * eps) / (2 * eps) : lam1;
  const a2 = lam2 < eps ? (lam2 * lam2 + eps * eps) / (2 * eps) : lam2;
  const a3 = lam3 < eps ? (lam3 * lam3 + eps * eps) / (2 * eps) : lam3;
  const GLh = bottom.hv;
  const GLhu = bottom.hu * vb;
  const GLhv = bottom.hv * vb + 0.5 * G * bottom.h * bottom.h;
  const GRh = top.hv;
  const GRhu = top.hu * vt;
  const GRhv = top.hv * vt + 0.5 * G * top.h * top.h;
  const dh = top.h - bottom.h;
  const dhu = top.hu - bottom.hu;
  const dhv = top.hv - bottom.hv;
  const coeff1 = 0.5 * ((a3 - a2) * dh + (a3 - a1) * (dhv - vRoe * dh) / (2 * cRoe));
  const coeff2 = a2 * dhu - a2 * uRoe * dh;
  const coeff3 = 0.5 * ((a2 - a1) * dh + (a3 - a1) * (dhv - vRoe * dh) / (2 * cRoe));
  const fh = 0.5 * (GLh + GRh) - 0.5 * (coeff1 + coeff2 + coeff3);
  const fhu = 0.5 * (GLhu + GRhu) - 0.5 * (uRoe * coeff1 + uRoe * coeff2 + uRoe * coeff3);
  const fhv = 0.5 * (GLhv + GRhv) - 0.5 * (vRoe * coeff1 + uRoe * coeff2 + (vRoe + cRoe) * coeff3);
  return { fh, fhu, fhv };
}

function bedSlopeSourceX(state: ShallowWaterState, i: number, j: number): number {
  if (j === 0 || j === state.cols - 1) return 0;
  const dZdx = (state.z[i][j + 1] - state.z[i][j - 1]) / (2 * state.dx);
  return -G * state.h[i][j] * dZdx;
}

function bedSlopeSourceY(state: ShallowWaterState, i: number, j: number): number {
  if (i === 0 || i === state.rows - 1) return 0;
  const dZdy = (state.z[i + 1][j] - state.z[i - 1][j]) / (2 * state.dy);
  return -G * state.h[i][j] * dZdy;
}

function frictionSource(h: number, hu: number, hv: number): { sx: number; sy: number } {
  const hi = Math.max(h, DRY_THRESHOLD);
  const u = hu / hi;
  const v = hv / hi;
  const speed = Math.sqrt(u * u + v * v);
  if (speed < 1e-10) return { sx: 0, sy: 0 };
  const cf = G * MANNING_N * MANNING_N / Math.pow(hi, 1.0 / 3.0);
  const factor = cf * speed / hi;
  return { sx: -factor * hu, sy: -factor * hv };
}

export function applyBoundaryConditions(
  state: ShallowWaterState,
  boundary: BoundaryCondition,
  time: number
): void {
  const upstreamVal = interpolateTimeSeries(boundary.upstreamValue, time);
  const downstreamVal = interpolateTimeSeries(boundary.downstreamValue, time);
  for (let i = 0; i < state.rows; i++) {
    if (boundary.upstreamType === 'water_level') {
      const wl = upstreamVal;
      state.h[i][0] = Math.max(wl - state.z[i][0], DRY_THRESHOLD);
      if (state.h[i][0] > DRY_THRESHOLD) {
        const h0 = Math.max(state.h[i][1], DRY_THRESHOLD);
        state.hu[i][0] = state.hu[i][1] * state.h[i][0] / h0;
        state.hv[i][0] = state.hv[i][1] * state.h[i][0] / h0;
      }
    } else {
      const q = upstreamVal;
      state.hu[i][0] = q / (state.rows * state.dy);
      if (state.h[i][0] < 0.1) state.h[i][0] = Math.max(state.h[i][1], 0.5);
    }
    if (boundary.downstreamType === 'water_level') {
      const wl = downstreamVal;
      state.h[i][state.cols - 1] = Math.max(wl - state.z[i][state.cols - 1], DRY_THRESHOLD);
      if (state.h[i][state.cols - 1] > DRY_THRESHOLD) {
        const hN = Math.max(state.h[i][state.cols - 2], DRY_THRESHOLD);
        state.hu[i][state.cols - 1] = state.hu[i][state.cols - 2] * state.h[i][state.cols - 1] / hN;
        state.hv[i][state.cols - 1] = state.hv[i][state.cols - 2] * state.h[i][state.cols - 1] / hN;
      }
    } else if (boundary.downstreamType === 'discharge') {
      const q = downstreamVal;
      state.hu[i][state.cols - 1] = q / (state.rows * state.dy);
    } else {
      const h0 = state.h[i][state.cols - 2];
      const u0 = state.hu[i][state.cols - 2] / Math.max(h0, DRY_THRESHOLD);
      state.h[i][state.cols - 1] = h0;
      state.hu[i][state.cols - 1] = h0 * u0 * 0.95;
      state.hv[i][state.cols - 1] = 0;
    }
  }
  for (let j = 0; j < state.cols; j++) {
    state.h[0][j] = state.h[1][j];
    state.hu[0][j] = state.hu[1][j];
    state.hv[0][j] = 0;
    state.h[state.rows - 1][j] = state.h[state.rows - 2][j];
    state.hu[state.rows - 1][j] = state.hu[state.rows - 2][j];
    state.hv[state.rows - 1][j] = 0;
  }
}

function interpolateTimeSeries(series: { time: number; value: number }[], t: number): number {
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

export function stepShallowWater(
  state: ShallowWaterState,
  dt: number,
  boundary: BoundaryCondition,
  time: number
): void {
  const { rows, cols, dx, dy } = state;
  const newH: number[][] = [];
  const newHu: number[][] = [];
  const newHv: number[][] = [];
  for (let i = 0; i < rows; i++) {
    newH[i] = new Array(cols).fill(0);
    newHu[i] = new Array(cols).fill(0);
    newHv[i] = new Array(cols).fill(0);
  }
  for (let i = 1; i < rows - 1; i++) {
    for (let j = 1; j < cols - 1; j++) {
      const left: ConservedVar = { h: state.h[i][j - 1], hu: state.hu[i][j - 1], hv: state.hv[i][j - 1] };
      const right: ConservedVar = { h: state.h[i][j + 1], hu: state.hu[i][j + 1], hv: state.hv[i][j + 1] };
      const center: ConservedVar = { h: state.h[i][j], hu: state.hu[i][j], hv: state.hv[i][j] };
      const fL = roeFluxX(left, center);
      const fR = roeFluxX(center, right);
      const bottom: ConservedVar = { h: state.h[i - 1][j], hu: state.hu[i - 1][j], hv: state.hv[i - 1][j] };
      const top: ConservedVar = { h: state.h[i + 1][j], hu: state.hu[i + 1][j], hv: state.hv[i + 1][j] };
      const gB = roeFluxY(bottom, center);
      const gT = roeFluxY(center, top);
      const bsx = bedSlopeSourceX(state, i, j);
      const bsy = bedSlopeSourceY(state, i, j);
      const fr = frictionSource(state.h[i][j], state.hu[i][j], state.hv[i][j]);
      const dtdx = dt / dx;
      const dtdy = dt / dy;
      newH[i][j] = state.h[i][j] - dtdx * (fR.fh - fL.fh) - dtdy * (gT.fh - gB.fh);
      newHu[i][j] = state.hu[i][j] - dtdx * (fR.fhu - fL.fhu) - dtdy * (gT.fhu - gB.fhu) + dt * (bsx + fr.sx);
      newHv[i][j] = state.hv[i][j] - dtdx * (fR.fhv - fL.fhv) - dtdy * (gT.fhv - gB.fhv) + dt * (bsy + fr.sy);
      newH[i][j] = Math.max(newH[i][j], 0);
      if (newH[i][j] < DRY_THRESHOLD) {
        newHu[i][j] = 0;
        newHv[i][j] = 0;
      }
    }
  }
  for (let i = 1; i < rows - 1; i++) {
    for (let j = 1; j < cols - 1; j++) {
      state.h[i][j] = newH[i][j];
      state.hu[i][j] = newHu[i][j];
      state.hv[i][j] = newHv[i][j];
    }
  }
  applyBoundaryConditions(state, boundary, time + dt);
}

export function extractFlowField(
  state: ShallowWaterState,
  time: number
): { velocityU: number[][]; velocityV: number[][]; waterDepth: number[][]; waterLevel: number[][] } {
  const velocityU: number[][] = [];
  const velocityV: number[][] = [];
  const waterDepth: number[][] = [];
  const waterLevel: number[][] = [];
  for (let i = 0; i < state.rows; i++) {
    velocityU[i] = [];
    velocityV[i] = [];
    waterDepth[i] = [];
    waterLevel[i] = [];
    for (let j = 0; j < state.cols; j++) {
      const hi = Math.max(state.h[i][j], 0);
      waterDepth[i][j] = hi;
      waterLevel[i][j] = hi + state.z[i][j];
      if (hi > DRY_THRESHOLD) {
        velocityU[i][j] = state.hu[i][j] / hi;
        velocityV[i][j] = state.hv[i][j] / hi;
      } else {
        velocityU[i][j] = 0;
        velocityV[i][j] = 0;
      }
    }
  }
  return { velocityU, velocityV, waterDepth, waterLevel };
}
