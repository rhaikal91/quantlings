import { LANES } from "@/lib/looks";

export type ToteRow = {
  lane: number;
  name: string;
  /** 1 = starting equity. */
  equity: number;
  /** -1 to 1. */
  position: number;
  out: boolean;
  mine?: boolean;
};

/** The live standings, styled after a racetrack tote board. */
export function ToteBoard({ rows, live }: { rows: ToteRow[]; live: boolean }) {
  const sorted = [...rows].sort((a, b) => Number(a.out) - Number(b.out) || b.equity - a.equity);
  return (
    <div className="overflow-hidden rounded-md border-2 border-ink bg-board">
      <div className="flex items-center justify-between border-b border-hedge px-3 py-2 text-sm text-chalk">
        <span>Standings</span>
        {live && (
          <span className="flex items-center gap-2 text-silk">
            <span className="blink h-2 w-2 rounded-full bg-silk" />
            live
          </span>
        )}
      </div>
      <ol>
        {sorted.map((r, place) => {
          const lane = LANES[r.lane % LANES.length];
          const delta = (r.equity - 1) * 100;
          return (
            <li
              key={r.lane}
              className="grid grid-cols-[1.4rem_2rem_1fr_auto] items-center gap-x-2 border-b border-hedge/50 px-3 py-2 last:border-b-0"
            >
              <span className="tote text-lg text-chalk">{place + 1}</span>
              <span className="cloth" style={{ background: lane.bg, color: lane.fg }}>
                {r.lane + 1}
              </span>
              <span className="min-w-0">
                <span className={`block truncate font-semibold ${r.out ? "text-chalk line-through" : ""}`}>
                  {r.name}
                  {r.mine && <span className="ml-2 text-sm font-normal text-tote">yours</span>}
                </span>
                {/* position meter: left of centre is short, right is long */}
                <span className="relative mt-1 block h-1.5 rounded bg-hedge/60" aria-hidden="true">
                  <span className="absolute left-1/2 top-[-2px] h-[10px] w-px bg-chalk" />
                  {!r.out && (
                    <span
                      className="absolute top-0 h-full rounded"
                      style={{
                        left: r.position >= 0 ? "50%" : `${50 + r.position * 50}%`,
                        width: `${Math.abs(r.position) * 50}%`,
                        background: r.position >= 0 ? "var(--color-mint)" : "var(--color-silk)",
                      }}
                    />
                  )}
                </span>
              </span>
              <span
                className="tote text-right text-xl"
                style={{ color: r.out ? "var(--color-silk)" : delta >= 0 ? "var(--color-tote)" : "var(--color-rail)" }}
              >
                {r.out ? (
                  "OUT"
                ) : (
                  <>
                    {delta >= 0 ? "+" : "−"}
                    {Math.floor(Math.abs(delta) + 0.05)}
                    {/* the dot-matrix face has no clean decimal point, so draw one */}
                    <span className="mx-[0.12em] inline-block h-[0.16em] w-[0.16em] bg-current align-baseline" />
                    {Math.floor((Math.abs(delta) + 0.05) * 10) % 10}
                    <span className="sr-only"> percent</span>
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
