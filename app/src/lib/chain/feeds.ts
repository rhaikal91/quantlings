import { PublicKey } from "@solana/web3.js";
import { ORACLE_PROGRAM_ID } from "./constants";

export type Feed = {
  /** Pyth Lazer feed id. */
  id: number;
  symbol: string;
  name: string;
  /** Decimal exponent from the Lazer feed list (the on-chain field is wrong). */
  exponent: number;
  /** Rough character of the arena, shown in the lobby. */
  temper: "steady" | "lively" | "wild";
};

export const FEEDS: Feed[] = [
  { id: 6, symbol: "SOL", name: "Solana", exponent: -8, temper: "lively" },
  { id: 1, symbol: "BTC", name: "Bitcoin", exponent: -8, temper: "steady" },
  { id: 2, symbol: "ETH", name: "Ethereum", exponent: -8, temper: "steady" },
  { id: 9, symbol: "BONK", name: "Bonk", exponent: -10, temper: "wild" },
  { id: 10, symbol: "WIF", name: "dogwifhat", exponent: -8, temper: "wild" },
  { id: 4, symbol: "PEPE", name: "Pepe", exponent: -10, temper: "wild" },
  { id: 13, symbol: "DOGE", name: "Dogecoin", exponent: -8, temper: "lively" },
  { id: 110, symbol: "HYPE", name: "Hyperliquid", exponent: -8, temper: "lively" },
  { id: 182, symbol: "FARTCOIN", name: "Fartcoin", exponent: -8, temper: "wild" },
];

export function feedById(id: number): Feed | undefined {
  return FEEDS.find((f) => f.id === id);
}

/** Canonical oracle account for a Lazer id (the same derivation the program uses). */
export function feedAddress(lazerId: number): PublicKey {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("price_feed"), Buffer.from("pyth-lazer"), Buffer.from(String(lazerId))],
    ORACLE_PROGRAM_ID,
  )[0];
}

export type FeedPrice = { price: number; raw: bigint; publishTime: number; postedSlot: bigint };

/** Decode a PriceUpdateV3 account as served by the rollup. */
export function decodeFeed(data: Uint8Array, exponent: number): FeedPrice | null {
  if (data.length < 8 + 32 + 1 + 32 + 60) return null;
  // DataView rather than Buffer helpers: browser Buffer shims lack the 64-bit readers
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let off = 8 + 32;
  off += view.getUint8(off) === 0 ? 2 : 1;
  off += 32;
  const raw = view.getBigInt64(off, true);
  const publishTime = Number(view.getBigInt64(off + 20, true));
  const postedSlot = view.getBigUint64(off + 52, true);
  return { price: Number(raw) * 10 ** exponent, raw, publishTime, postedSlot };
}
