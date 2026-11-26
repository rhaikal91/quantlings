import { RaceStatus } from "@/lib/chain/constants";
import { allow, clientIp, house, parseKey } from "@/lib/server";

const MAX_ENTRY_FEE = 50_000_000;

/** Enters creatures from the house stable into an open race. */
export async function POST(request: Request) {
  const { race, count } = (await request.json().catch(() => ({}))) as { race?: string; count?: number };
  const address = parseKey(race);
  if (!address) return Response.json({ error: "Invalid race" }, { status: 400 });
  if (!allow(`rivals:${clientIp(request)}`, 20, 3_600_000)) {
    return Response.json({ error: "Too many invitations. Try again later." }, { status: 429 });
  }
  try {
    const { keypair, client } = house();
    const found = await client.race(address);
    if (!found || found.delegated || found.race.status !== RaceStatus.Open) {
      return Response.json({ error: "This race is no longer open." }, { status: 409 });
    }
    const entryFee = Number(found.race.entryFee.toString());
    if (entryFee > MAX_ENTRY_FEE) {
      return Response.json({ error: "The house stable does not enter races above 0.05 SOL." }, { status: 409 });
    }
    const seats = found.race.maxRacers - found.race.racerCount;
    const want = Math.max(1, Math.min(Number(count) || 1, seats, 5));
    if (seats <= 0) return Response.json({ error: "The race is full." }, { status: 409 });

    const entered = new Set(
      found.race.racers.slice(0, found.race.racerCount).map((r) => r.creature.toBase58()),
    );
    const stable = (await client.creaturesOf(keypair.publicKey))
      .filter((c) => c.account.status === 1 && !entered.has(c.publicKey.toBase58()))
      .sort(() => Math.random() - 0.5)
      .slice(0, want);
    if (!stable.length) return Response.json({ error: "The house stable has no creatures ready." }, { status: 503 });

    const joined: string[] = [];
    for (const creature of stable) {
      await client.joinRace(address, creature.publicKey);
      joined.push(creature.publicKey.toBase58());
    }
    return Response.json({ joined });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
