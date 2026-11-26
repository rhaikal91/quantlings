/**
 * TypeScript mirror of programs/quantlings/src/sim.rs and genome.rs.
 * Integer-exact: every division truncates toward zero like Rust's, and the
 * two products that overflow 2^53 use BigInt. Checked against the program's
 * golden vectors in scripts/sim-check.ts.
 */

export const GENOME_LEN = 48;
export const EQ_START = 1_000_000;
export const KO_LEVEL = 50_000;
export const R_CLAMP = 20_000_000;
export const VOL_INIT = 20_000;
export const VOL_FLOOR = 2_000;
export const DEADBAND = 100;
export const ONE = 1000;
export const N_IN = 8;
export const N_HID = 4;
export const HID_DIV = 96;
export const OUT_DIV = 128;
export const OUT_W = N_IN * N_HID;
export const OUT_BIAS = OUT_W + N_HID;
export const N_WEIGHTS = OUT_BIAS + 1;

export const INPUT_NAMES = [
  "Last move",
  "Short momentum",
  "Long momentum",
  "Volatility",
  "Own position",
  "Own profit",
  "Time left",
  "Bias",
] as const;

export type Market = { vol: number; volSlow: number; momFast: number; momSlow: number; z: number };

export const newMarket = (): Market => ({
  vol: VOL_INIT,
  volSlow: VOL_INIT,
  momFast: 0,
  momSlow: 0,
  z: 0,
});

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const clampBig = (v: bigint, lo: bigint, hi: bigint) => (v < lo ? lo : v > hi ? hi : v);

/** Return between two raw oracle prices in units of 1e-9, clamped to +/-2%. */
export function tickReturn(last: bigint, now: bigint): number {
  if (last <= 0n || now <= 0n) return 0;
  const r = ((now - last) * 1_000_000_000n) / last;
  return Number(clampBig(r, BigInt(-R_CLAMP), BigInt(R_CLAMP)));
}

export function updateMarket(m: Market, r: number): void {
  const denom = Math.max(m.vol, VOL_FLOOR);
  m.z = clamp(Math.trunc((r * 1000) / denom), -4000, 4000);
  const absR = Math.abs(r);
  m.vol += Math.trunc((absR - m.vol) / 8);
  m.volSlow += Math.trunc((absR - m.volSlow) / 64);
  m.momFast += Math.trunc((m.z - m.momFast) / 4);
  m.momSlow += Math.trunc((m.z - m.momSlow) / 16);
}

export function features(
  m: Market,
  position: number,
  equity: number,
  tick: number,
  total: number,
): number[] {
  const base = Math.max(m.volSlow, VOL_FLOOR);
  const volRegime = clamp(Math.trunc(((m.vol - m.volSlow) * 1000) / base), -1000, 1000);
  const pnl = clamp(Math.trunc(((equity - EQ_START) * 2000) / EQ_START), -1000, 1000);
  const t = Math.max(1, total);
  const timeLeft = 1000 - Math.trunc((2000 * tick) / t);
  return [
    clamp(Math.trunc(m.z / 2), -ONE, ONE),
    clamp(m.momFast * 2, -ONE, ONE),
    clamp(m.momSlow * 4, -ONE, ONE),
    volRegime,
    clamp(position, -ONE, ONE),
    pnl,
    clamp(timeLeft, -ONE, ONE),
    ONE,
  ];
}

/** Hidden-layer activations, exposed for the brain diagram. */
export function hidden(genome: ArrayLike<number>, x: number[]): number[] {
  const h: number[] = [];
  for (let j = 0; j < N_HID; j++) {
    let s = 0;
    for (let i = 0; i < N_IN; i++) s += genome[j * N_IN + i] * x[i];
    h.push(clamp(Math.trunc(s / HID_DIV), -ONE, ONE));
  }
  return h;
}

/** The creature's target position, -1000 (max short) to 1000 (max long). */
export function forward(genome: ArrayLike<number>, x: number[]): number {
  let out = genome[OUT_BIAS] * ONE;
  const h = hidden(genome, x);
  for (let j = 0; j < N_HID; j++) out += genome[OUT_W + j] * h[j];
  return clamp(Math.trunc(out / OUT_DIV), -ONE, ONE);
}

export function applyReturn(equity: number, position: number, leverage: number, r: number): number {
  const pnl =
    (BigInt(equity) * BigInt(position) * BigInt(leverage) * BigInt(r)) / (1000n * 1_000_000_000n);
  const next = BigInt(equity) + pnl;
  return Number(next < 0n ? 0n : next);
}

export function tradeCost(equity: number, delta: number, leverage: number, feeNano: number): number {
  const cost =
    (BigInt(equity) * BigInt(Math.abs(delta)) * BigInt(leverage) * BigInt(feeNano)) /
    (1000n * 1_000_000_000n);
  return Number(cost);
}

// ------------------------------------------------------------------ genome

const MASK = (1n << 64n) - 1n;

export function splitmix64(state: { s: bigint }): bigint {
  state.s = (state.s + 0x9e3779b97f4a7c15n) & MASK;
  let z = state.s;
  z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK;
  z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK;
  return z ^ (z >> 31n);
}

/** Same expansion the program applies to VRF output when a creature hatches. */
export function hatchGenome(randomness: Uint8Array): number[] {
  const streams = [0, 1, 2, 3].map((i) => {
    let v = 0n;
    for (let b = 7; b >= 0; b--) v = (v << 8n) | BigInt(randomness[i * 8 + b]);
    return { s: v };
  });
  const out: number[] = [];
  for (let i = 0; i < GENOME_LEN; i++) {
    const byte = Number((splitmix64(streams[i & 3]) >> 32n) & 0xffn);
    const g = byte > 127 ? byte - 256 : byte;
    out.push(g === -128 ? -127 : g);
  }
  return out;
}

// ---------------------------------------------------------------- one race

export type RunnerState = {
  equity: number;
  position: number;
  koTick: number;
  flips: number;
};

export type SimResult = {
  runners: RunnerState[];
  /** Equity per tick per runner, as a fraction of the start (1 = even). */
  equity: number[][];
  /** Position per tick per runner, -1..1. */
  position: number[][];
};

/** Run whole genomes over a raw price path with the on-chain rules. */
export function simulate(
  genomes: ArrayLike<number>[],
  prices: bigint[],
  leverage: number,
  feeNano: number,
): SimResult {
  const total = prices.length - 1;
  const m = newMarket();
  const runners: RunnerState[] = genomes.map(() => ({
    equity: EQ_START,
    position: 0,
    koTick: 0,
    flips: 0,
  }));
  const equity: number[][] = [];
  const position: number[][] = [];
  for (let t = 0; t < total; t++) {
    const r = tickReturn(prices[t], prices[t + 1]);
    for (const rc of runners) {
      if (rc.koTick) continue;
      rc.equity = applyReturn(rc.equity, rc.position, leverage, r);
      if (rc.equity <= KO_LEVEL) Object.assign(rc, { equity: 0, position: 0, koTick: t + 1 });
    }
    updateMarket(m, r);
    runners.forEach((rc, i) => {
      if (rc.koTick) return;
      const x = features(m, rc.position, rc.equity, t, total);
      const target = forward(genomes[i], x);
      const delta = target - rc.position;
      if (Math.abs(delta) >= DEADBAND) {
        rc.equity -= tradeCost(rc.equity, delta, leverage, feeNano);
        if (rc.position !== 0 && target !== 0 && rc.position > 0 !== target > 0) rc.flips++;
        rc.position = target;
        if (rc.equity <= KO_LEVEL) Object.assign(rc, { equity: 0, position: 0, koTick: t + 1 });
      }
    });
    equity.push(runners.map((rc) => rc.equity / EQ_START));
    position.push(runners.map((rc) => rc.position / ONE));
  }
  return { runners, equity, position };
}
