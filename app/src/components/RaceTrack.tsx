"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LANES, coatOf } from "@/lib/looks";
import { traitsOf } from "@/lib/traits";

export type TrackRacer = {
  name: string;
  genome: ArrayLike<number>;
  /** Tick at which it was liquidated, plus one; zero while alive. */
  koTick: number;
};

type Props = {
  racers: TrackRacer[];
  /** equity[tick][racer], 1 = starting equity. */
  equity: number[][];
  /** position[tick][racer], -1 (max short) to 1 (max long). */
  position: number[][];
  /** Price change since the start, as a fraction, per tick. */
  price: number[];
  total: number;
  tickMs: number;
  symbol: string;
  finished: boolean;
};

const H = 540;
const Y0 = 26;
const Y1 = 402;
const BAND0 = 438;
const BAND1 = 512;

/** On a phone the chart is drawn in fewer units, so type and heads stay legible. */
function useCompact() {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    const sync = () => setCompact(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return compact;
}

const pct = (v: number) => {
  const p = Math.round((v - 1) * 100);
  return p === 0 ? "even" : `${p > 0 ? "+" : "−"}${Math.abs(p)}%`;
};

// Gridlines at round equity levels. The axis is logarithmic, so a creature
// that doubles and one that halves sit the same distance from "even".
const LEVELS = [0.1, 0.25, 0.5, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 2, 3, 5, 8];

export function RaceTrack({ racers, equity, position, price, total, tickMs, symbol, finished }: Props) {
  const n = equity.length;
  const count = racers.length;
  const compact = useCompact();
  const W = compact ? 560 : 1000;
  const X0 = compact ? 58 : 62;
  const X1 = W - (compact ? 78 : 100);

  // The vertical scale only ever widens during a race, so lines never jump.
  const scale = useRef({ lo: 0.85, hi: 1.18, ticks: 0 });
  if (n < scale.current.ticks) scale.current = { lo: 0.85, hi: 1.18, ticks: 0 };
  scale.current.ticks = n;
  for (let t = 0; t < n; t++) {
    for (let i = 0; i < count; i++) {
      const ko = racers[i].koTick;
      if (ko && t >= ko - 1) continue;
      const v = equity[t][i];
      if (v < scale.current.lo * 1.04) scale.current.lo = Math.max(0.08, v * 0.9);
      if (v > scale.current.hi * 0.96) scale.current.hi = v * 1.1;
    }
  }
  const { lo, hi } = scale.current;

  // rounded so server and browser floating point agree during hydration
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const x = (t: number) => r1(X0 + ((t + 1) / total) * (X1 - X0));
  const span = Math.log(hi / lo);
  const y = (v: number) => r1(Y1 - (Math.log(Math.min(hi, Math.max(lo, v)) / lo) / span) * (Y1 - Y0));

  const grid = useMemo(() => {
    const inRange = LEVELS.filter((v) => v >= lo && v <= hi);
    // keep labels from crowding: drop levels closer than 26 units to the last kept
    const kept: number[] = [];
    for (const v of inRange) {
      const yy = Y1 - (Math.log(v / lo) / Math.log(hi / lo)) * (Y1 - Y0);
      const prev = kept.length ? Y1 - (Math.log(kept[kept.length - 1] / lo) / Math.log(hi / lo)) * (Y1 - Y0) : Infinity;
      if (v === 1 || prev - yy >= 26) kept.push(v);
    }
    return kept;
  }, [lo, hi]);
  const quarters = compact ? [0.5] : [0.25, 0.5, 0.75];

  const paths = racers.map((r, i) => {
    const last = r.koTick ? Math.min(n, r.koTick - 1) : n;
    let d = `M${X0},${y(1).toFixed(1)}`;
    for (let t = 0; t < last; t++) d += `L${x(t).toFixed(1)},${y(equity[t][i]).toFixed(1)}`;
    return d;
  });

  const tips = racers.map((r, i) => {
    if (n === 0) return { x: X0, y: y(1), pos: 0, eq: 1 };
    if (r.koTick) {
      const at = Math.min(n, r.koTick) - 1;
      return { x: x(at), y: Y1 - 4, pos: 0, eq: 0 };
    }
    return { x: x(n - 1), y: y(equity[n - 1][i]), pos: position[n - 1][i], eq: equity[n - 1][i] };
  });

  // leader drawn last so it sits on top
  const order = racers.map((_, i) => i).sort((a, b) => tips[a].eq - tips[b].eq);

  const priceLo = Math.min(0, ...price);
  const priceHi = Math.max(0, ...price);
  const pSpan = Math.max(priceHi - priceLo, 0.0004);
  const py = (v: number) => r1(BAND1 - 6 - ((v - priceLo) / pSpan) * (BAND1 - BAND0 - 12));
  let pricePath = `M${X0},${py(0).toFixed(1)}`;
  for (let t = 0; t < price.length; t++) pricePath += `L${x(t).toFixed(1)},${py(price[t]).toFixed(1)}`;
  const lastPrice = price.length ? price[price.length - 1] : 0;

  const seconds = Math.round((total * tickMs) / 1000);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="block h-auto w-full select-none"
      role="img"
      aria-label={`Race chart: equity of ${count} creatures over ${seconds} seconds against the ${symbol} price`}
    >
      <defs>
        <pattern id="finish" width="12" height="12" patternUnits="userSpaceOnUse">
          <rect width="12" height="12" fill="#F2EAD3" />
          <rect width="6" height="6" fill="#10201A" />
          <rect x="6" y="6" width="6" height="6" fill="#10201A" />
        </pattern>
        {racers.map((_, i) => (
          <clipPath key={i} id={`head-${i}`}>
            <circle r="21" />
          </clipPath>
        ))}
      </defs>

      <rect x={X0} y={Y0} width={X1 - X0} height={Y1 - Y0} fill="#0A2C20" />

      {grid.map((v) => (
        <g key={v}>
          <line
            x1={X0}
            x2={X1}
            y1={y(v)}
            y2={y(v)}
            stroke={v === 1 ? "#F2EAD3" : "#23694D"}
            strokeWidth={v === 1 ? 1.5 : 1}
            strokeDasharray={v === 1 ? "6 6" : undefined}
            opacity={v === 1 ? 0.7 : 0.8}
          />
          <text x={X0 - 8} y={y(v) + 4} textAnchor="end" fontSize="15" fill="#A9C2B0">
            {pct(v)}
          </text>
        </g>
      ))}

      {quarters.map((q) => (
        <g key={q}>
          <line x1={X0 + q * (X1 - X0)} x2={X0 + q * (X1 - X0)} y1={Y0} y2={Y1} stroke="#23694D" strokeDasharray="2 6" />
          <text x={X0 + q * (X1 - X0)} y={Y1 + 20} textAnchor="middle" fontSize="15" fill="#A9C2B0">
            {Math.round(seconds * q)}s
          </text>
        </g>
      ))}
      <text x={X0} y={Y1 + 20} textAnchor="middle" fontSize="15" fill="#A9C2B0">
        start
      </text>
      <rect x={X1} y={Y0} width="12" height={Y1 - Y0} fill="url(#finish)" />
      <text x={X1 + 6} y={Y1 + 20} textAnchor="middle" fontSize="15" fill="#F2EAD3">
        finish
      </text>

      {/* the market the field is trading */}
      <rect x={X0} y={BAND0} width={X1 - X0} height={BAND1 - BAND0} fill="#0A2C20" />
      <line x1={X0} x2={X1} y1={py(0)} y2={py(0)} stroke="#23694D" strokeDasharray="4 5" />
      <path d={pricePath} fill="none" stroke="#F2B01E" strokeWidth="2" strokeLinejoin="round" />
      <text x={compact ? X0 + 8 : X1 + 20} y={BAND0 + (compact ? 18 : 22)} fontSize="17" fontWeight="700" fill="#F2B01E">
        {symbol}
        <tspan
          x={compact ? undefined : X1 + 20}
          dx={compact ? 8 : undefined}
          dy={compact ? undefined : 20}
          fontSize="15"
          fontWeight="400"
          fill={lastPrice >= 0 ? "#7CE08A" : "#E8452F"}
        >
          {`${lastPrice >= 0 ? "+" : "−"}${Math.abs(lastPrice * 100).toFixed(3)}%`}
        </tspan>
      </text>

      {order.map((i) => (
        <path
          key={i}
          d={paths[i]}
          fill="none"
          stroke={LANES[i % LANES.length].bg}
          strokeWidth={racers[i].koTick ? 2 : 3.5}
          strokeLinejoin="round"
          strokeLinecap="round"
          opacity={racers[i].koTick ? 0.45 : 1}
        />
      ))}

      {order.map((i) => {
        const tip = tips[i];
        const lane = LANES[i % LANES.length];
        const out = racers[i].koTick > 0;
        const style = traitsOf(racers[i].genome).style;
        const size = 8 + Math.abs(tip.pos) * 9;
        return (
          <g
            key={i}
            style={{
              transform: `translate(${tip.x}px, ${tip.y}px)`,
              transition: n > 1 && !finished ? `transform ${tickMs}ms linear` : undefined,
            }}
          >
            {!out && Math.abs(tip.pos) > 0.08 && (
              <path
                d={
                  tip.pos > 0
                    ? `M0 ${-28 - size} L${size * 0.8} -28 L${-size * 0.8} -28Z`
                    : `M0 ${28 + size} L${size * 0.8} 28 L${-size * 0.8} 28Z`
                }
                fill={tip.pos > 0 ? "#7CE08A" : "#E8452F"}
                stroke="#10201A"
                strokeWidth="1.5"
              />
            )}
            <circle r="23" fill={out ? "#3a4a42" : lane.bg} stroke="#10201A" strokeWidth="2.5" />
            <image
              href={`/art/${style}.webp`}
              x="-25"
              y="-27"
              width="50"
              height="50"
              clipPath={`url(#head-${i})`}
              filter={`url(#coat-${coatOf(racers[i].genome)})`}
              opacity={out ? 0.5 : 1}
              transform={out ? "rotate(18)" : undefined}
            />
            <rect x="-30" y="8" width="20" height="20" rx="3" fill={lane.bg} stroke="#10201A" strokeWidth="2" />
            <text
              x="-20"
              y="23"
              textAnchor="middle"
              fontSize="15"
              fill={lane.fg}
              style={{ fontFamily: "var(--font-display)" }}
            >
              {i + 1}
            </text>
            {out && (
              <text x="0" y="-30" textAnchor="middle" fontSize="13" fontWeight="700" fill="#E8452F">
                liquidated
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
