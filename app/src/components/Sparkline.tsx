/** A bare price line, used for the arena's live market. */
export function Sparkline({ values, className = "" }: { values: number[]; className?: string }) {
  if (values.length < 2) {
    return <div className={`${className} grid place-items-center text-sm text-chalk`}>Reading the feed…</div>;
  }
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const d = values
    .map((v, i) => `${i ? "L" : "M"}${((i / (values.length - 1)) * 200).toFixed(1)},${(46 - ((v - lo) / span) * 42).toFixed(1)}`)
    .join("");
  const up = values[values.length - 1] >= values[0];
  return (
    <svg viewBox="0 0 200 50" preserveAspectRatio="none" className={className} aria-hidden="true">
      <path d={d} fill="none" stroke={up ? "#7CE08A" : "#E8452F"} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
