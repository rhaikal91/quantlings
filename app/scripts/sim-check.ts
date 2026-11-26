/**
 * Checks the TypeScript simulation against the Rust program's golden vectors
 * (printed by `cargo test golden_vectors -- --nocapture`).
 */
import {
  DEADBAND,
  EQ_START,
  applyReturn,
  features,
  forward,
  hatchGenome,
  newMarket,
  tickReturn,
  tradeCost,
  updateMarket,
} from "../src/lib/sim";

const GENOME = [
  -26, -120, 9, -32, 120, -23, 54, 127, 83, 11, -119, -100, 89, -93, -10, -91, -109, 121, 114,
  -104, -17, 70, -94, -28, 60, -122, -51, 5, 32, 23, -25, 45, -104, -32, 109, 5, 107, -36, -122,
  -89, 44, 74, -99, 68, -14, -78, -108, 95,
];
const TRACE = [
  [9597, -603, 999397],
  [65586, 1000, 978065],
  [54110, -216, 1003305],
  [0, 1000, 1002085],
  [4717, 1000, 1004448],
  [-91180, -543, 957177],
  [-130430, -543, 991072],
];
const PRICES = [
  6_924_604_797n, 6_924_671_255n, 6_925_125_421n, 6_925_500_142n, 6_925_500_142n, 6_925_532_812n,
  6_924_901_337n, 6_923_998_120n,
];

const randomness = Uint8Array.from({ length: 32 }, (_, i) => (i * 37 + 11) & 0xff);
const genome = hatchGenome(randomness);
let ok = JSON.stringify(genome) === JSON.stringify(GENOME);
console.log("genome expansion", ok ? "matches" : "DIFFERS");

const m = newMarket();
let eq = EQ_START;
let pos = 0;
for (let t = 1; t < PRICES.length; t++) {
  const r = tickReturn(PRICES[t - 1], PRICES[t]);
  eq = applyReturn(eq, pos, 500, r);
  updateMarket(m, r);
  const target = forward(genome, features(m, pos, eq, t, 240));
  if (Math.abs(target - pos) >= DEADBAND) {
    eq -= tradeCost(eq, target - pos, 500, 2000);
    pos = target;
  }
  const want = TRACE[t - 1];
  const same = r === want[0] && pos === want[1] && eq === want[2];
  if (!same) console.log(`tick ${t}: got ${[r, pos, eq]} want ${want}`);
  ok &&= same;
}
console.log(ok ? "PASS: TypeScript sim is identical to the program" : "FAIL");
process.exit(ok ? 0 : 1);
