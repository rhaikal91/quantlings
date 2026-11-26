/**
 * Everything cosmetic about a creature, derived from the 11 genes that follow
 * its net weights: a racehorse-style name, racing silks, and a coat tint.
 */
import { N_WEIGHTS } from "./sim";

const FIRST = [
  "Limit", "Dead", "Paper", "Fat", "Margin", "Dark", "Short", "Golden", "Thin", "Late",
  "Wick", "Bid", "Naked", "Blue", "Iron", "Lucky", "Sticky", "Quiet", "Greedy", "Lazy",
  "Sharp", "Hot", "Cold", "Bold", "Sly", "Grand", "Odd", "Rogue", "Dusty", "Merry",
  "Brave", "Rusty", "Slick", "Wild", "Silent", "Double", "Lone", "Royal", "Pocket", "Midnight",
];

const SECOND = [
  "Up", "Cat", "Hands", "Finger", "Call", "Pool", "Squeeze", "Cross", "Book", "Print",
  "Hunter", "Wanted", "Put", "Chip", "Condor", "Strangle", "Fill", "Tape", "Spread", "Carry",
  "Basis", "Candle", "Gamma", "Whale", "Ledger", "Ticker", "Hedge", "Rally", "Dip", "Float",
  "Arb", "Wedge", "Sweep", "Lot", "Stop", "Bounce", "Roll", "Tick", "Bagger", "Alpha",
];

const u = (g: number) => g + 128;

export function nameOf(genome: ArrayLike<number>): string {
  const g = (i: number) => u(genome[N_WEIGHTS + i] ?? 0);
  const a = FIRST[(g(0) + g(2) * 7) % FIRST.length];
  const b = SECOND[(g(1) + g(3) * 13) % SECOND.length];
  return `${a} ${b}`;
}

export const SILK_COLORS = [
  "#E8452F", // scarlet
  "#F2B01E", // amber
  "#F2EAD3", // rail white
  "#5B9BFF", // sky
  "#2748B8", // royal
  "#FF8FC8", // pink
  "#6FE07F", // lime
  "#FF7A1A", // orange
  "#7B4BD6", // violet
  "#12A89A", // teal
  "#10201A", // ink
] as const;

export const SILK_PATTERNS = [
  "plain",
  "hoops",
  "stripes",
  "halves",
  "quarters",
  "chevrons",
  "spots",
  "sash",
  "checks",
  "diamond",
] as const;

export type SilkPattern = (typeof SILK_PATTERNS)[number];

export type Silks = { pattern: SilkPattern; body: string; trim: string };

export function silksOf(genome: ArrayLike<number>): Silks {
  const g = (i: number) => u(genome[N_WEIGHTS + i] ?? 0);
  const body = g(4) % SILK_COLORS.length;
  let trim = g(5) % SILK_COLORS.length;
  if (trim === body) trim = (trim + 3) % SILK_COLORS.length;
  return {
    pattern: SILK_PATTERNS[g(6) % SILK_PATTERNS.length],
    body: SILK_COLORS[body],
    trim: SILK_COLORS[trim],
  };
}

/** Spot colours the grayscale portrait is printed in. */
export const COATS = [
  "#C98B4B", // chestnut
  "#8FA7B8", // slate blue
  "#C9614A", // rust
  "#8DB07F", // sage
  "#A77BB0", // plum
  "#D8B25A", // straw
  "#7E8F99", // pewter
  "#D98F9C", // rose
] as const;

export function coatOf(genome: ArrayLike<number>): number {
  return u(genome[N_WEIGHTS + 7] ?? 0) % COATS.length;
}

/**
 * Lane colours follow racing's saddle-cloth convention (1 red, 2 white,
 * 3 blue, 4 yellow, 5 green), with pink standing in for the usual black six,
 * which would vanish against the turf.
 */
export const LANES = [
  { bg: "#E8452F", fg: "#F2EAD3" },
  { bg: "#F2EAD3", fg: "#10201A" },
  { bg: "#5B9BFF", fg: "#10201A" },
  { bg: "#FFD12E", fg: "#10201A" },
  { bg: "#6FE07F", fg: "#10201A" },
  { bg: "#FF8FC8", fg: "#10201A" },
] as const;
