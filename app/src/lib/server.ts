import "server-only";

import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import bs58 from "bs58";
import { KeypairSigner, QuantlingsClient } from "./chain/client";
import { ER_RPC } from "./chain/constants";

/** Upstream Solana devnet RPC. Kept server-side so any API key stays private. */
export const UPSTREAM_RPC = process.env.SOLANA_RPC_URL ?? "https://rpc.magicblock.app/devnet";

let cached: { keypair: Keypair; client: QuantlingsClient } | null = null;

/**
 * The house wallet: tops up guest wallets, owns the rival stable, and
 * finishes and settles races so spectators never have to sign for it.
 */
export function house() {
  if (cached) return cached;
  const secret = process.env.HOUSE_SECRET_KEY;
  if (!secret) throw new Error("HOUSE_SECRET_KEY is not configured");
  const bytes = secret.trim().startsWith("[")
    ? Uint8Array.from(JSON.parse(secret))
    : bs58.decode(secret.trim());
  const keypair = Keypair.fromSecretKey(bytes);
  const base = new Connection(UPSTREAM_RPC, "confirmed");
  const er = new Connection(ER_RPC, "confirmed");
  cached = { keypair, client: new QuantlingsClient(base, er, new KeypairSigner(keypair)) };
  return cached;
}

export function parseKey(value: unknown): PublicKey | null {
  if (typeof value !== "string" || value.length < 32 || value.length > 44) return null;
  try {
    return new PublicKey(value);
  } catch {
    return null;
  }
}

/** Small in-memory limiter. Good enough to stop a loop from draining devnet SOL. */
const hits = new Map<string, number[]>();
export function allow(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  return true;
}

export function clientIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}
