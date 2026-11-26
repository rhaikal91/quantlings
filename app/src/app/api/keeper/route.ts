import { PROGRAM_ID, RaceStatus } from "@/lib/chain/constants";
import { betPda } from "@/lib/chain/pdas";
import { allow, clientIp, house, parseKey } from "@/lib/server";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Moves a race forward on behalf of whoever is watching: nudges a stalled
 * race, commits a finished one back to Solana, settles the pot and pays out
 * bets. Every step is permissionless on-chain; this only saves signatures.
 */
export async function POST(request: Request) {
  const { race } = (await request.json().catch(() => ({}))) as { race?: string };
  const address = parseKey(race);
  if (!address) return Response.json({ error: "Invalid race" }, { status: 400 });
  if (!allow(`keeper:${clientIp(request)}`, 120, 3_600_000)) {
    return Response.json({ error: "Too many requests" }, { status: 429 });
  }
  const steps: string[] = [];
  try {
    const { client } = house();
    let found = await client.race(address);
    if (!found) return Response.json({ error: "Race not found" }, { status: 404 });

    // a live race whose crank has stalled: tick it by hand for a while
    if (found.delegated && found.race.status === RaceStatus.Live) {
      const deadline = Date.now() + 25_000;
      let lastTick = found.race.tick;
      let stalledSince = Date.now();
      while (Date.now() < deadline) {
        await sleep(Math.max(200, found.race.tickMs));
        const now = await client.race(address);
        if (!now || now.race.status !== RaceStatus.Live) {
          found = now ?? found;
          break;
        }
        if (now.race.tick !== lastTick) {
          lastTick = now.race.tick;
          stalledSince = Date.now();
        } else if (Date.now() - stalledSince > 1500) {
          await client.tick(address, now.race.lazerId).catch(() => undefined);
          steps.push("tick");
        }
        found = now;
      }
    }

    if (found.delegated && found.race.status === RaceStatus.Finished) {
      await client.finishRace(address).catch((e) => {
        // another keeper may already have committed it
        if (!/RaceNotFinished|already|not delegated/i.test(String(e))) throw e;
      });
      steps.push("committed");
      found = { race: await client.waitForUndelegation(address, 45_000), delegated: false };
    }

    if (!found.delegated && found.race.status === RaceStatus.Finished) {
      const info = await client.base.getAccountInfo(address);
      if (info?.owner.equals(PROGRAM_ID)) {
        await client.settleRace(address, found.race).catch((e) => {
          if (!/RaceNotFinished/i.test(String(e))) throw e;
        });
        steps.push("settled");
        found = (await client.race(address)) ?? found;
      }
    }

    if (!found.delegated && found.race.status === RaceStatus.Settled && found.race.betsOpen > 0) {
      const bets = await client.program.account.bet.all([
        { memcmp: { offset: 8, bytes: address.toBase58() } },
      ]);
      for (const bet of bets) {
        if (!bet.publicKey.equals(betPda(address, bet.account.bettor))) continue;
        await client.claimBet(address, bet.account.bettor).catch(() => undefined);
      }
      steps.push(`paid ${bets.length} bets`);
    }

    return Response.json({ status: found.race.status, delegated: found.delegated, steps });
  } catch (e) {
    return Response.json({ error: (e as Error).message, steps }, { status: 500 });
  }
}
