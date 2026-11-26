import { COATS, LANES, coatOf, silksOf, type Silks } from "@/lib/looks";
import { isGenomeEmpty, traitsOf } from "@/lib/traits";

const INK = "#10201A";
const PAPER = "#F2EAD3";

const channel = (hex: string, i: number) => (parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255).toFixed(3);

/**
 * One SVG filter per coat colour. Each remaps the grayscale illustration to a
 * three-stop ramp (ink, coat, paper), which is what makes a single drawing
 * read as a two-colour screen print in any coat. Rendered once in the layout.
 */
export function CoatFilters() {
  return (
    <svg width="0" height="0" aria-hidden="true" className="absolute">
      <defs>
        {COATS.map((coat, i) => (
          <filter key={coat} id={`coat-${i}`} colorInterpolationFilters="sRGB">
            <feComponentTransfer>
              {(["R", "G", "B"] as const).map((c, k) => {
                const Func = `feFunc${c}` as "feFuncR";
                return (
                  <Func
                    key={c}
                    type="table"
                    tableValues={`${channel(INK, k)} ${channel(coat, k)} ${channel(PAPER, k)}`}
                  />
                );
              })}
            </feComponentTransfer>
          </filter>
        ))}
      </defs>
    </svg>
  );
}

/** Jockey silks as a roundel: the creature's unique colours and pattern. */
export function SilksRoundel({ silks, id }: { silks: Silks; id: string }) {
  const { body, trim, pattern } = silks;
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
      <defs>
        <clipPath id={`silk-${id}`}>
          <circle cx="50" cy="50" r="46" />
        </clipPath>
      </defs>
      <g clipPath={`url(#silk-${id})`}>
        <rect width="100" height="100" fill={body} />
        {pattern === "hoops" &&
          [8, 36, 64, 92].map((y) => <rect key={y} y={y - 7} width="100" height="14" fill={trim} />)}
        {pattern === "stripes" &&
          [8, 36, 64, 92].map((x) => <rect key={x} x={x - 7} width="14" height="100" fill={trim} />)}
        {pattern === "halves" && <rect x="50" width="50" height="100" fill={trim} />}
        {pattern === "quarters" && (
          <>
            <rect x="50" width="50" height="50" fill={trim} />
            <rect y="50" width="50" height="50" fill={trim} />
          </>
        )}
        {pattern === "chevrons" &&
          [10, 40, 70].map((y) => (
            <path key={y} d={`M0 ${y + 20} L50 ${y - 8} L100 ${y + 20} L100 ${y + 34} L50 ${y + 6} L0 ${y + 34}Z`} fill={trim} />
          ))}
        {pattern === "spots" &&
          [
            [22, 22], [50, 14], [78, 22], [14, 50], [36, 44], [64, 44], [86, 50], [22, 78], [50, 70], [78, 78],
          ].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="8" fill={trim} />)}
        {pattern === "sash" && <path d="M-10 20 L20 -10 L110 80 L80 110Z" fill={trim} />}
        {pattern === "checks" &&
          [0, 1, 2, 3].flatMap((r) =>
            [0, 1, 2, 3].map((c) =>
              (r + c) % 2 === 0 ? <rect key={`${r}${c}`} x={c * 25} y={r * 25} width="25" height="25" fill={trim} /> : null,
            ),
          )}
        {pattern === "diamond" && <path d="M50 8 L92 50 L50 92 L8 50Z" fill={trim} />}
      </g>
      <circle cx="50" cy="50" r="46" fill="none" stroke={INK} strokeWidth="4" />
    </svg>
  );
}

type PortraitProps = {
  genome: ArrayLike<number>;
  /** Shows the saddle-cloth number for this lane (0-based). */
  lane?: number;
  className?: string;
  /** Dimmed and tilted: the creature has been liquidated. */
  out?: boolean;
};

export function Portrait({ genome, lane, className = "", out = false }: PortraitProps) {
  const empty = isGenomeEmpty(genome);
  const key = Array.from(genome).slice(37, 46).join("_");

  if (empty) {
    return (
      <div className={`relative aspect-square ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/art/egg.webp"
          alt="An unhatched egg"
          className="wobble absolute inset-[8%] h-[84%] w-[84%] object-contain"
          style={{ filter: "url(#coat-5)" }}
        />
      </div>
    );
  }

  const { style } = traitsOf(genome);
  return (
    <div className={`relative aspect-square ${className}`}>
      <div className="absolute inset-[6%]">
        <SilksRoundel silks={silksOf(genome)} id={key} />
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/art/${style}.webp`}
        alt=""
        loading="lazy"
        className="absolute inset-0 h-full w-full object-contain transition-[filter,transform] duration-300"
        style={{
          filter: `url(#coat-${coatOf(genome)})${out ? " grayscale(1) brightness(0.55)" : ""}`,
          transform: out ? "rotate(14deg) translateY(6%)" : undefined,
        }}
      />
      {lane !== undefined && (
        <span
          className="cloth absolute bottom-0 left-0"
          style={{ background: LANES[lane % LANES.length].bg, color: LANES[lane % LANES.length].fg }}
        >
          {lane + 1}
        </span>
      )}
    </div>
  );
}
