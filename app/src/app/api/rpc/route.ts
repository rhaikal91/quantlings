import { UPSTREAM_RPC, allow, clientIp } from "@/lib/server";

/**
 * JSON-RPC proxy to Solana devnet. The browser talks to this route so the
 * upstream endpoint (and any API key in it) never reaches the client.
 */
const ALLOWED = new Set([
  "getAccountInfo",
  "getMultipleAccounts",
  "getProgramAccounts",
  "getBalance",
  "getLatestBlockhash",
  "getBlockHeight",
  "getSlot",
  "getEpochInfo",
  "getVersion",
  "getGenesisHash",
  "getMinimumBalanceForRentExemption",
  "getFeeForMessage",
  "getRecentPrioritizationFees",
  "getSignatureStatuses",
  "getSignaturesForAddress",
  "getTransaction",
  "simulateTransaction",
  "sendTransaction",
]);

export async function POST(request: Request) {
  if (!allow(`rpc:${clientIp(request)}`, 600, 60_000)) {
    return Response.json({ error: "Too many requests" }, { status: 429 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const calls = Array.isArray(body) ? body : [body];
  for (const call of calls) {
    const method = (call as { method?: unknown })?.method;
    if (typeof method !== "string" || !ALLOWED.has(method)) {
      return Response.json(
        { jsonrpc: "2.0", id: (call as { id?: unknown })?.id ?? null, error: { code: -32601, message: `Method not allowed: ${String(method)}` } },
        { status: 200 },
      );
    }
  }
  const upstream = await fetch(UPSTREAM_RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return new Response(upstream.body, {
    status: upstream.status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}
