/**
 * Reads a creature's temperament out of its net by probing it: feed it
 * controlled situations and watch what position it asks for. Nothing here is
 * stored on-chain; it is all derived from the genome.
 */
import { GENOME_LEN, N_WEIGHTS, forward, simulate, splitmix64 } from "./sim";

export type Style =
  | "chaser"
  | "fader"
  | "bull"
  | "bear"
  | "twitcher"
  | "sloth"
  | "coward"
  | "gambler";

export const STYLES: Record<Style, { label: string; blurb: string }> = {
  chaser: { label: "Chaser", blurb: "Buys strength and sells weakness. Loves a trend." },
  fader: { label: "Fader", blurb: "Leans against every move. Thrives in choppy markets." },
  bull: { label: "Bull", blurb: "Long almost no matter what. Needs the market to rise." },
  bear: { label: "Bear", blurb: "Short almost no matter what. Needs the market to fall." },
  twitcher: { label: "Twitcher", blurb: "Flips sides constantly and bleeds trading fees." },
  sloth: { label: "Sloth", blurb: "Barely takes a position. Hard to liquidate, hard to win with." },
  coward: { label: "Coward", blurb: "Cuts its bet the moment it is losing." },
  gambler: { label: "Gambler", blurb: "Bets bigger when it is losing. Wins big or busts." },
};

export type Traits = {
  style: Style;
  /** Average bet size, 0 to 1. */
  nerve: number;
  /** Side changes per 100 ticks in a choppy market. */
  tempo: number;
  /** Long/short lean, -1 to 1. */
  lean: number;
  /** +1 follows the trend, -1 fades it. */
  trend: number;
  /** Bet size when losing minus when winning: + doubles down, - backs off. */
  grit: number;
};

function rng(seed: bigint) {
  const state = { s: seed };
  return () => Number(splitmix64(state) % 2001n) - 1000;
}

// Fixed probe situations, shared by every creature so traits are comparable.
const PROBES: number[][] = (() => {
  const next = rng(0xc0ffeen);
  return Array.from({ length: 96 }, () => [
    next(),
    next(),
    next(),
    next(),
    next(),
    next(),
    next(),
    1000,
  ]);
})();

// A fixed choppy price path for measuring how often a creature changes sides.
const CHOP: bigint[] = (() => {
  const next = rng(0xfeedn);
  const prices = [7_000_000_000n];
  for (let i = 0; i < 100; i++) {
    const r = BigInt(Math.trunc((next() * 40_000) / 1000));
    const last = prices[prices.length - 1];
    prices.push(last + (last * r) / 1_000_000_000n);
  }
  return prices;
})();

const cache = new Map<string, Traits>();

export function traitsOf(genome: ArrayLike<number>): Traits {
  const key = Array.from(genome).slice(0, N_WEIGHTS).join(",");
  const hit = cache.get(key);
  if (hit) return hit;

  let sum = 0;
  let sumAbs = 0;
  let trend = 0;
  let grit = 0;
  for (const p of PROBES) {
    const out = forward(genome, p);
    sum += out;
    sumAbs += Math.abs(out);
    const up = forward(genome, [600, 700, 700, p[3], p[4], p[5], p[6], 1000]);
    const down = forward(genome, [-600, -700, -700, p[3], p[4], p[5], p[6], 1000]);
    trend += up - down;
    const losing = forward(genome, [p[0], p[1], p[2], p[3], p[4], -800, p[6], 1000]);
    const winning = forward(genome, [p[0], p[1], p[2], p[3], p[4], 800, p[6], 1000]);
    grit += Math.abs(losing) - Math.abs(winning);
  }
  const n = PROBES.length;
  const nerve = sumAbs / n / 1000;
  const lean = sum / n / 1000;
  const trendScore = trend / n / 2000;
  const gritScore = grit / n / 1000;
  const tempo = simulate([genome], CHOP, 300, 0).runners[0].flips;

  let style: Style;
  if (nerve < 0.46) style = "sloth";
  else if (tempo >= 30) style = "twitcher";
  else if (Math.abs(lean) > 0.5 && Math.abs(trendScore) < 0.3) style = lean > 0 ? "bull" : "bear";
  else if (gritScore > 0.18) style = "gambler";
  else if (gritScore < -0.18) style = "coward";
  else style = trendScore >= 0 ? "chaser" : "fader";

  const traits = { style, nerve, tempo, lean, trend: trendScore, grit: gritScore };
  cache.set(key, traits);
  return traits;
}

export function isGenomeEmpty(genome: ArrayLike<number>): boolean {
  for (let i = 0; i < GENOME_LEN; i++) if (genome[i] !== 0) return false;
  return true;
}
