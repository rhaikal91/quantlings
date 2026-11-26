"use client";

import { useEffect, useMemo, useState } from "react";
import ticks from "@/lib/fixtures/ticks-6.json";
import { nameOf } from "@/lib/looks";
import { hatchGenome, simulate } from "@/lib/sim";
import { RaceTrack } from "./RaceTrack";
import { ToteBoard } from "./ToteBoard";

// Five wild genomes (expanded from fixed seeds exactly as the program does).
const SEEDS = [
  [52, 192, 139, 162, 92, 232, 157, 96, 241, 190, 119, 239, 145, 102, 36, 43, 197, 72, 5, 135, 119, 53, 118, 24, 104, 150, 8, 194, 9, 193, 123, 70],
  [9, 101, 171, 160, 21, 218, 169, 255, 168, 146, 145, 27, 90, 185, 21, 139, 17, 188, 252, 144, 228, 120, 171, 191, 122, 109, 96, 220, 158, 240, 226, 34],
  [15, 116, 55, 62, 25, 105, 128, 43, 61, 64, 159, 37, 58, 3, 252, 131, 198, 184, 45, 11, 173, 231, 172, 228, 61, 47, 118, 131, 148, 58, 105, 83],
  [51, 111, 174, 66, 253, 120, 202, 177, 167, 252, 188, 23, 246, 56, 202, 255, 60, 117, 198, 227, 126, 47, 130, 86, 171, 210, 161, 193, 31, 170, 144, 124],
  [202, 0, 152, 18, 160, 101, 125, 27, 70, 180, 21, 49, 254, 127, 85, 208, 183, 87, 94, 37, 202, 160, 179, 84, 233, 246, 59, 243, 101, 111, 37, 238],
];

const LEVERAGE = 1500;
const STEP_MS = 110;

/**
 * A lap run in the browser with the same integer rules as the on-chain
 * program, over a minute of SOL prices recorded from the rollup's oracle.
 */
export function Exhibition() {
  const run = useMemo(() => {
    const genomes = SEEDS.map((s) => hatchGenome(Uint8Array.from(s)));
    const prices = ticks.prices.map((p) => BigInt(p));
    const sim = simulate(genomes, prices, LEVERAGE, 2000);
    const start = Number(prices[0]);
    return {
      genomes,
      sim,
      price: prices.slice(1).map((p) => Number(p) / start - 1),
      total: prices.length - 1,
    };
  }, []);

  const [n, setN] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setN(run.total);
      setPaused(true);
    }
  }, [run.total]);

  useEffect(() => {
    if (paused) return;
    const done = n >= run.total;
    const t = setTimeout(() => setN(done ? 0 : n + 1), done ? 4000 : STEP_MS);
    return () => clearTimeout(t);
  }, [n, paused, run.total]);

  const racers = run.genomes.map((g, i) => {
    const ko = run.sim.runners[i].koTick;
    return { name: nameOf(g), genome: g, koTick: ko && ko <= n ? ko : 0 };
  });
  const equity = run.sim.equity.slice(0, n);
  const position = run.sim.position.slice(0, n);
  const rows = racers.map((r, i) => ({
    lane: i,
    name: r.name,
    equity: n ? equity[n - 1][i] : 1,
    position: n ? position[n - 1][i] : 0,
    out: r.koTick > 0,
  }));

  return (
    <figure>
      <div className="grid gap-4 lg:grid-cols-[1fr_19rem]">
        <div className="panel min-w-0 p-2 sm:p-3">
          <RaceTrack
            racers={racers}
            equity={equity}
            position={position}
            price={run.price.slice(0, n)}
            total={run.total}
            tickMs={STEP_MS}
            symbol="SOL"
            finished={n >= run.total}
          />
        </div>
        <ToteBoard rows={rows} live={false} />
      </div>
      <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-chalk">
        <span>
          Exhibition lap: five wild creatures at {LEVERAGE}x over a minute of SOL prices recorded from the
          rollup&apos;s oracle, sped up. Real races run on-chain.
        </span>
        <button type="button" className="link text-rail" onClick={() => setPaused((p) => !p)}>
          {paused ? "Play" : "Pause"}
        </button>
      </figcaption>
    </figure>
  );
}
