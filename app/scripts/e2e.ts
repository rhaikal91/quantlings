/**
 * End-to-end run against devnet and the MagicBlock rollup:
 * hatch (VRF) -> breed (VRF) -> create race -> join -> bet -> delegate ->
 * start (crank) -> live ticks -> commit + undelegate -> settle -> claim -> close.
 *
 *   pnpm e2e            full run
 *   pnpm e2e --quick    reuse existing creatures, short race
 */
import { Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import BN from "bn.js";
import fs from "node:fs";
import path from "node:path";
import {
  KeypairSigner,
  QuantlingsClient,
  makeConnections,
  measureSlotMs,
  minTickSlots,
} from "../src/lib/chain/client";
import { RaceStatus } from "../src/lib/chain/constants";
import { decodeFeed, feedAddress, feedById } from "../src/lib/chain/feeds";

const ROOT = path.resolve(__dirname, "../..");
const BASE_RPC = process.env.BASE_RPC ?? "https://rpc.magicblock.app/devnet";
const QUICK = process.argv.includes("--quick");
const NO_CRANK = process.argv.includes("--no-crank");
const LAZER_ID = Number(process.env.LAZER_ID ?? 6);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const sol = (lamports: number | bigint) => (Number(lamports) / LAMPORTS_PER_SOL).toFixed(4);

function loadKeypair(file: string, create = false): Keypair {
  const full = path.join(ROOT, ".devnet", file);
  if (!fs.existsSync(full)) {
    if (!create) throw new Error(`missing ${full}`);
    const kp = Keypair.generate();
    fs.writeFileSync(full, JSON.stringify(Array.from(kp.secretKey)), { mode: 0o600 });
    return kp;
  }
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(full, "utf8"))));
}

function step(label: string) {
  const t0 = Date.now();
  process.stdout.write(`\n▸ ${label}\n`);
  return (detail = "") => console.log(`  ✓ ${detail} (${Date.now() - t0} ms)`);
}

async function main() {
  const { base, er } = makeConnections(BASE_RPC);
  const admin = loadKeypair("deployer.json");
  const rival = loadKeypair("rival.json", true);
  const a = new QuantlingsClient(base, er, new KeypairSigner(admin));
  const b = new QuantlingsClient(base, er, new KeypairSigner(rival));
  console.log(`player A ${admin.publicKey.toBase58()}  ${sol(await base.getBalance(admin.publicKey))} SOL`);

  if ((await base.getBalance(rival.publicKey)) < 0.15 * LAMPORTS_PER_SOL) {
    const done = step("fund player B");
    const tx = new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: admin.publicKey,
        toPubkey: rival.publicKey,
        lamports: 0.3 * LAMPORTS_PER_SOL,
      }),
    );
    await a.program.provider.sendAndConfirm!(tx, []);
    done("0.3 SOL");
  }
  console.log(`player B ${rival.publicKey.toBase58()}  ${sol(await base.getBalance(rival.publicKey))} SOL`);

  if (!(await a.treasuryExists())) {
    const done = step("initialize treasury");
    done(await a.initialize());
  }

  // ---------------------------------------------------------------- creatures
  let mineA = (await a.creaturesOf(admin.publicKey)).filter((c) => c.account.status === 1);
  let mineB = (await b.creaturesOf(rival.publicKey)).filter((c) => c.account.status === 1);

  if (!QUICK || mineA.length < 2 || mineB.length < 1) {
    const done = step("hatch 2 creatures for A and 1 for B (VRF on base layer)");
    const t0 = Date.now();
    const [h1, h2, h3] = await Promise.all([a.hatch(), a.hatch(), b.hatch()]);
    console.log(`  requests sent in ${Date.now() - t0} ms`);
    const [c1, c2, c3] = await Promise.all([
      a.waitForCreature(h1.creature),
      a.waitForCreature(h2.creature),
      b.waitForCreature(h3.creature),
    ]);
    done(`genomes filled; first weights ${c1.genome.slice(0, 6)} | ${c2.genome.slice(0, 6)} | ${c3.genome.slice(0, 6)}`);

    const doneBreed = step("breed A's two creatures (VRF crossover)");
    const kid = await a.breed(h1.creature, h2.creature);
    const child = await a.waitForCreature(kid.creature);
    const fromA = child.genome.filter((g, i) => g === c1.genome[i]).length;
    const fromB = child.genome.filter((g, i) => g === c2.genome[i]).length;
    doneBreed(`generation ${child.generation}; ${fromA} genes match parent A, ${fromB} match parent B`);

    mineA = (await a.creaturesOf(admin.publicKey)).filter((c) => c.account.status === 1);
    mineB = (await b.creaturesOf(rival.publicKey)).filter((c) => c.account.status === 1);
  }
  console.log(`A owns ${mineA.length} creatures, B owns ${mineB.length}`);

  // --------------------------------------------------------------------- race
  const slotMs = await measureSlotMs(er);
  const tickMs = 250;
  const params = {
    lazerId: LAZER_ID,
    totalTicks: QUICK ? 40 : 120,
    tickMs,
    minTickSlots: minTickSlots(tickMs, slotMs),
    leverage: 1000,
    feeNano: 2000,
    entryFee: new BN(0.01 * LAMPORTS_PER_SOL),
    maxRacers: 4,
  };
  console.log(`rollup slot ≈ ${slotMs.toFixed(1)} ms → min ${params.minTickSlots} slots between ticks`);

  let done = step(`create race on ${feedById(LAZER_ID)?.symbol} (${params.totalTicks} ticks @ ${tickMs} ms, ${params.leverage}x)`);
  const { race } = await a.createRace(params);
  done(race.toBase58());

  done = step("join: two of A's creatures, one of B's; B bets on racer 0");
  await a.joinRace(race, mineA[0].publicKey);
  await a.joinRace(race, mineA[1].publicKey);
  await b.joinRace(race, mineB[0].publicKey);
  await b.placeBet(race, 0, new BN(0.005 * LAMPORTS_PER_SOL));
  done("3 racers, pot 0.03 SOL, bet pool 0.005 SOL");

  done = step("delegating to a non-approved validator is refused");
  const rogue = new PublicKey("MUS3hc9TCw4cGC12vHNoYcCGzJG1txjgQLZWVoeNHNd");
  const refused = await a.delegateRace(race, rogue).then(
    () => null,
    (e) => String(e?.error?.errorMessage ?? e?.message ?? e),
  );
  if (!refused || !/approved rollup validator/.test(refused)) {
    throw new Error(`expected BadValidator, got: ${refused ?? "success"}`);
  }
  done(refused);

  done = step("delegate race to the rollup");
  await a.delegateRace(race);
  await a.waitForDelegation(race);
  done("rollup owns the race state");

  const feedInfo = await er.getAccountInfo(feedAddress(LAZER_ID));
  const px = feedInfo ? decodeFeed(feedInfo.data, feedById(LAZER_ID)!.exponent) : null;
  console.log(`  oracle price ${px?.price.toFixed(4)} (age ${px ? (Date.now() / 1000 - px.publishTime).toFixed(1) : "?"} s)`);

  done = step(`start race${NO_CRANK ? " (manual ticks)" : " + schedule crank"}`);
  const startSig = await a.startRace(race, LAZER_ID, !NO_CRANK);
  done(startSig);

  // watch it run
  const t0 = Date.now();
  let lastTick = -1;
  let lastProgress = Date.now();
  let manualTicks = 0;
  let finished = false;
  const seen: number[] = [];
  while (!finished) {
    const info = await er.getAccountInfo(race, "processed");
    if (info) {
      const r = a.decodeRace(info.data);
      if (r.tick !== lastTick) {
        seen.push(Date.now() - t0);
        lastTick = r.tick;
        lastProgress = Date.now();
        if (r.tick % 10 === 0 || r.status !== RaceStatus.Live) {
          const eq = Array.from({ length: r.racerCount }, (_, i) =>
            `${(Number(r.racers[i].equity) / 10_000).toFixed(1)}%@${r.racers[i].position}`,
          ).join("  ");
          console.log(`  tick ${String(r.tick).padStart(3)}  ${eq}`);
        }
      }
      if (r.status !== RaceStatus.Live) finished = true;
    }
    // if the crank stalls, drive the race by hand
    if (!finished && Date.now() - lastProgress > (NO_CRANK ? tickMs : 2500)) {
      await a.tick(race, LAZER_ID).catch((e) => console.log("  manual tick failed:", e.message));
      manualTicks++;
      lastProgress = Date.now();
    }
    await sleep(NO_CRANK ? 40 : 120);
  }
  const elapsed = Date.now() - t0;
  console.log(
    `  race ran ${lastTick} ticks in ${(elapsed / 1000).toFixed(1)} s ` +
      `(${(elapsed / Math.max(1, lastTick)).toFixed(0)} ms per tick), manual ticks: ${manualTicks}`,
  );

  done = step("commit result and undelegate");
  const finishSig = await a.finishRace(race);
  console.log(`  rollup tx ${finishSig}`);
  const committed = await a.waitForUndelegation(race);
  done(`back on Solana, winner is racer ${committed.winner}`);

  const before = await Promise.all([base.getBalance(admin.publicKey), base.getBalance(rival.publicKey)]);
  done = step("settle on base layer");
  await b.settleRace(race, committed);
  const after = await Promise.all([base.getBalance(admin.publicKey), base.getBalance(rival.publicKey)]);
  done(`A ${sol(after[0] - before[0])} SOL, B ${sol(after[1] - before[1])} SOL (B paid the fee)`);

  for (let i = 0; i < committed.racerCount; i++) {
    const c = await a.creature(committed.racers[i].creature);
    console.log(
      `  racer ${i} rank ${committed.racers[i].rank} equity ${(Number(committed.racers[i].equity) / 10_000).toFixed(1)}% ` +
        `flips ${committed.racers[i].flips} ko ${committed.racers[i].koTick} | record ${c?.wins}/${c?.races} earnings ${sol(Number(c?.earnings ?? 0))}`,
    );
  }

  done = step("claim bet and close race");
  const bBefore = await base.getBalance(rival.publicKey);
  await a.claimBet(race, rival.publicKey);
  console.log(`  B bet payout ${sol((await base.getBalance(rival.publicKey)) - bBefore)} SOL`);
  await a.closeRace(race);
  done("rent reclaimed");

  console.log(`\nAll steps passed. A ${sol(await base.getBalance(admin.publicKey))} SOL`);
  // websockets opened by confirmation keep the process alive
  process.exit(0);
}

main().catch((e) => {
  console.error("\nE2E FAILED:", e);
  if (e?.logs) console.error(e.logs.join("\n"));
  process.exit(1);
});
