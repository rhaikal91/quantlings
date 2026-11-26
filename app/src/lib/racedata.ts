import type { RaceAccount } from "./chain/client";
import { nameOf } from "./looks";
import type { TrackRacer } from "@/components/RaceTrack";

export type Series = {
  racers: TrackRacer[];
  equity: number[][];
  position: number[][];
  price: number[];
  total: number;
  tickMs: number;
};

/** Unpack the on-chain history buffers into plain series for the chart. */
export function seriesOf(race: RaceAccount, upTo?: number): Series {
  const n = Math.min(race.tick, upTo ?? race.tick);
  const count = race.racerCount;
  const racers: TrackRacer[] = [];
  for (let i = 0; i < count; i++) {
    const ko = race.racers[i].koTick;
    racers.push({
      name: nameOf(race.racers[i].genome),
      genome: race.racers[i].genome,
      koTick: ko && ko <= n ? ko : 0,
    });
  }
  const equity: number[][] = [];
  const position: number[][] = [];
  const price: number[] = [];
  for (let t = 0; t < n; t++) {
    equity.push(race.equityHist[t].slice(0, count).map((v: number) => v / 10_000));
    position.push(race.posHist[t].slice(0, count).map((v: number) => v / 100));
    price.push(race.priceHist[t] / 10_000_000);
  }
  return { racers, equity, position, price, total: race.totalTicks, tickMs: race.tickMs };
}

/** Index of the current leader, or -1 before the first tick. */
export function leaderOf(s: Series): number {
  const n = s.equity.length;
  if (!n) return -1;
  let best = -1;
  let bestEq = -1;
  s.racers.forEach((r, i) => {
    if (r.koTick) return;
    if (s.equity[n - 1][i] > bestEq) {
      bestEq = s.equity[n - 1][i];
      best = i;
    }
  });
  return best;
}

export type Payout = { first: number; second: number; rake: number };

/** Mirrors the program's settlement split. */
export function payoutOf(pot: number, racers: number): Payout {
  const rake = racers >= 2 ? Math.floor((pot * 500) / 10_000) : 0;
  const net = pot - rake;
  const first = racers >= 4 ? Math.floor((net * 7_500) / 10_000) : net;
  return { first, second: net - first, rake };
}

export const LEVERAGE_PRESETS = [
  { value: 250, label: "Paddock", note: "250x. Gentle swings, almost no liquidations." },
  { value: 1000, label: "Derby", note: "1000x. Big swings, the odd liquidation." },
  { value: 3000, label: "Bloodbath", note: "3000x. Few will finish." },
] as const;

export const LENGTH_PRESETS = [
  { ticks: 120, label: "Sprint", note: "30 seconds" },
  { ticks: 240, label: "Classic", note: "60 seconds" },
] as const;

export const ENTRY_PRESETS = [0, 5_000_000, 10_000_000, 50_000_000] as const;
