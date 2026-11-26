import type { Traits } from "@/lib/traits";

type Bar = { name: string; low: string; high: string; value: number };

/** Five temperament scales, each a marker between two named extremes. */
export function TraitBars({ traits }: { traits: Traits }) {
  const bars: Bar[] = [
    { name: "Nerve", low: "timid", high: "all in", value: traits.nerve },
    { name: "Tempo", low: "patient", high: "twitchy", value: Math.min(1, traits.tempo / 50) },
    { name: "Lean", low: "short", high: "long", value: (traits.lean + 1) / 2 },
    { name: "Trend", low: "fades it", high: "follows it", value: (Math.max(-1, Math.min(1, traits.trend * 1.6)) + 1) / 2 },
    { name: "When losing", low: "backs off", high: "doubles down", value: (Math.max(-1, Math.min(1, traits.grit * 2.5)) + 1) / 2 },
  ];
  return (
    <dl className="space-y-3">
      {bars.map((b) => (
        <div key={b.name}>
          <dt className="flex items-baseline justify-between text-sm">
            <span className="font-semibold">{b.name}</span>
            <span className="text-chalk">
              {b.low} to {b.high}
            </span>
          </dt>
          <dd className="relative mt-1 h-2 rounded bg-hedge/70">
            <span
              className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink bg-tote"
              style={{ left: `${Math.max(3, Math.min(97, b.value * 100))}%` }}
            />
            <span className="sr-only">{Math.round(b.value * 100)} out of 100</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
