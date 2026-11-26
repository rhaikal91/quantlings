import type { PublicKey } from "@solana/web3.js";
import type BN from "bn.js";

export const LAMPORTS = 1_000_000_000;

export function sol(lamports: number | bigint | BN, digits = 3): string {
  const n = typeof lamports === "number" ? lamports : Number(lamports.toString());
  const v = n / LAMPORTS;
  if (v !== 0 && Math.abs(v) < 0.001) return v.toFixed(4);
  return v.toFixed(digits).replace(/\.?0+$/, "") || "0";
}

export function short(key: PublicKey | string, n = 4): string {
  const s = typeof key === "string" ? key : key.toBase58();
  return `${s.slice(0, n)}…${s.slice(-n)}`;
}

/** Equity (1_000_000 = even) as a signed percentage, e.g. "+12.4%". */
export function pnl(equity: number): string {
  const p = (equity / 1_000_000 - 1) * 100;
  return `${p >= 0 ? "+" : ""}${p.toFixed(1)}%`;
}

export function signed(v: number, digits = 1): string {
  return `${v >= 0 ? "+" : ""}${v.toFixed(digits)}`;
}

export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function explorer(kind: "tx" | "address", id: string): string {
  return `https://explorer.solana.com/${kind}/${id}?cluster=devnet`;
}

export function ago(unixSeconds: number): string {
  const d = Math.max(0, Date.now() / 1000 - unixSeconds);
  if (d < 60) return "just now";
  if (d < 3600) return `${Math.floor(d / 60)} min ago`;
  if (d < 86400) return `${Math.floor(d / 3600)} h ago`;
  return `${Math.floor(d / 86400)} d ago`;
}

/** Turn an Anchor / RPC error into one plain sentence. */
export function explain(e: unknown): string {
  const anyE = e as { error?: { errorMessage?: string }; message?: string; logs?: string[] };
  if (anyE?.error?.errorMessage) return anyE.error.errorMessage;
  const msg = anyE?.message ?? String(e);
  if (/insufficient (funds|lamports)|0x1\b/i.test(msg)) return "Not enough SOL in this wallet.";
  if (/User rejected|rejected the request/i.test(msg)) return "Cancelled in the wallet.";
  if (/blockhash not found|block height exceeded/i.test(msg)) return "The network was slow to confirm. Try again.";
  const custom = msg.match(/Error Message: (.*?)\.?$/m);
  if (custom) return custom[1];
  return msg.length > 160 ? `${msg.slice(0, 160)}…` : msg;
}
