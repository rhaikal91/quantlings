import { LAMPORTS_PER_SOL, SystemProgram, Transaction } from "@solana/web3.js";
import { allow, clientIp, house, parseKey } from "@/lib/server";

const DRIP = 0.07 * LAMPORTS_PER_SOL;
const ENOUGH = 0.02 * LAMPORTS_PER_SOL;
const RESERVE = 0.5 * LAMPORTS_PER_SOL;

/** Tops up a guest wallet with devnet SOL so a new visitor can play at once. */
export async function POST(request: Request) {
  const { address } = (await request.json().catch(() => ({}))) as { address?: string };
  const to = parseKey(address);
  if (!to) return Response.json({ error: "Invalid address" }, { status: 400 });
  if (!allow(`faucet:${clientIp(request)}`, 8, 3_600_000) || !allow(`faucet:${to.toBase58()}`, 2, 3_600_000)) {
    return Response.json({ error: "This wallet was topped up recently. Try again later." }, { status: 429 });
  }
  try {
    const { keypair, client } = house();
    const [balance, reserve] = await Promise.all([
      client.base.getBalance(to),
      client.base.getBalance(keypair.publicKey),
    ]);
    if (balance >= ENOUGH) return Response.json({ funded: false, balance });
    if (reserve < RESERVE + DRIP) {
      return Response.json({ error: "The guest faucet is empty. Connect a devnet wallet instead." }, { status: 503 });
    }
    const tx = new Transaction().add(
      SystemProgram.transfer({ fromPubkey: keypair.publicKey, toPubkey: to, lamports: DRIP }),
    );
    const signature = await client.program.provider.sendAndConfirm!(tx, []);
    return Response.json({ funded: true, lamports: DRIP, signature });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
