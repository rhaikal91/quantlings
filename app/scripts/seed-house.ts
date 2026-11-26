/**
 * Funds the house wallet from the deployer and fills its stable.
 *   pnpm tsx scripts/seed-house.ts [targetCreatures=8] [topUpSol=3]
 */
import { Keypair, LAMPORTS_PER_SOL, SystemProgram, Transaction } from "@solana/web3.js";
import fs from "node:fs";
import path from "node:path";
import { KeypairSigner, QuantlingsClient, makeConnections } from "../src/lib/chain/client";
import { nameOf } from "../src/lib/looks";
import { traitsOf } from "../src/lib/traits";

const ROOT = path.resolve(__dirname, "../..");
const load = (f: string) =>
  Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(path.join(ROOT, ".devnet", f), "utf8"))));

async function main() {
  const target = Number(process.argv[2] ?? 8);
  const topUp = Number(process.argv[3] ?? 3);
  const { base, er } = makeConnections(process.env.BASE_RPC);
  const deployer = load("deployer.json");
  const houseKey = load("rival.json");
  const admin = new QuantlingsClient(base, er, new KeypairSigner(deployer));
  const house = new QuantlingsClient(base, er, new KeypairSigner(houseKey));

  const balance = await base.getBalance(houseKey.publicKey);
  if (balance < topUp * LAMPORTS_PER_SOL) {
    const lamports = Math.round(topUp * LAMPORTS_PER_SOL - balance);
    await admin.program.provider.sendAndConfirm!(
      new Transaction().add(SystemProgram.transfer({ fromPubkey: deployer.publicKey, toPubkey: houseKey.publicKey, lamports })),
      [],
    );
    console.log(`funded house with ${(lamports / LAMPORTS_PER_SOL).toFixed(2)} SOL`);
  }

  let stable = await house.creaturesOf(houseKey.publicKey);
  for (const c of stable.filter((c) => c.account.status === 0)) {
    await house.retryHatch(c.publicKey).catch(() => undefined);
    await house.waitForCreature(c.publicKey, 30_000).catch(() => undefined);
  }
  stable = await house.creaturesOf(houseKey.publicKey);
  let ready = stable.filter((c) => c.account.status === 1).length;
  while (ready < target) {
    const batch = Math.min(4, target - ready);
    const eggs = await Promise.all(Array.from({ length: batch }, () => house.hatch()));
    await Promise.all(eggs.map((e) => house.waitForCreature(e.creature, 40_000)));
    ready += batch;
    console.log(`hatched ${batch}, stable now ${ready}`);
  }
  stable = await house.creaturesOf(houseKey.publicKey);
  for (const c of stable.filter((c) => c.account.status === 1)) {
    console.log(` ${nameOf(c.account.genome).padEnd(18)} ${traitsOf(c.account.genome).style}`);
  }
  console.log(`house ${houseKey.publicKey.toBase58()} balance ${((await base.getBalance(houseKey.publicKey)) / LAMPORTS_PER_SOL).toFixed(3)} SOL`);
  process.exit(0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
