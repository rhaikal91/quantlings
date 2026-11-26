import { RaceStatus } from "@/lib/chain/constants";
import { allow, clientIp, house, parseKey } from "@/lib/server";

/** Starts a house-hosted race: delegate it to the rollup, then arm it. */
export async function POST(request: Request) {
  const { race } = (await request.json().catch(() => ({}))) as { race?: string };
  const address = parseKey(race);
  if (!address) return Response.json({ error: "Invalid race" }, { status: 400 });
  if (!allow(`start:${clientIp(request)}`, 60, 3_600_000)) {
    return Response.json({ error: "Too many requests" }, { status: 429 });
  }
  try {
    const { keypair, client } = house();
    const found = await client.race(address);
    if (!found) return Response.json({ error: "Race not found" }, { status: 404 });
    if (found.race.status !== RaceStatus.Open) return Response.json({ started: true });
    if (found.race.racerCount === 0) {
      return Response.json({ error: "Enter at least one creature first." }, { status: 409 });
    }
    if (!found.delegated) {
      if (!found.race.creator.equals(keypair.publicKey) && found.race.racerCount < found.race.maxRacers) {
        return Response.json({ error: "Only this race's creator can start it before it is full." }, { status: 403 });
      }
      await client.delegateRace(address);
      await client.waitForDelegation(address);
    }
    await client.startRace(address, found.race.lazerId, true);
    return Response.json({ started: true });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
