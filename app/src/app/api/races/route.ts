import BN from "bn.js";
import { measureSlotMs, minTickSlots } from "@/lib/chain/client";
import { MAX_RACERS, MAX_TICKS, RaceStatus } from "@/lib/chain/constants";
import { feedById } from "@/lib/chain/feeds";
import { allow, clientIp, house } from "@/lib/server";

const KEEP_REPLAYS = 24;
const TICK_MS = 250;

/**
 * Opens a race hosted by the house, so a guest never has to lock up rent.
 * Old settled races are closed to recycle that rent; the newest stay as replays.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    lazerId?: number;
    totalTicks?: number;
    leverage?: number;
    entryFee?: number;
    maxRacers?: number;
  };
  const lazerId = Number(body.lazerId);
  const totalTicks = Number(body.totalTicks);
  const leverage = Number(body.leverage);
  const entryFee = Number(body.entryFee);
  const maxRacers = Number(body.maxRacers);
  if (
    !feedById(lazerId) ||
    !(totalTicks >= 20 && totalTicks <= MAX_TICKS) ||
    !(leverage >= 1 && leverage <= 5000) ||
    !(entryFee >= 0 && entryFee <= 50_000_000) ||
    !(maxRacers >= 2 && maxRacers <= MAX_RACERS)
  ) {
    return Response.json({ error: "Those race settings are not allowed." }, { status: 400 });
  }
  if (!allow(`races:${clientIp(request)}`, 30, 3_600_000)) {
    return Response.json({ error: "You have opened a lot of races. Try again later." }, { status: 429 });
  }
  try {
    const { keypair, client } = house();

    const mine = (await client.allRaces()).filter((r) => r.race.creator.equals(keypair.publicKey) && !r.delegated);
    const stale = mine
      .filter(
        (r) =>
          (r.race.status === RaceStatus.Settled || r.race.status === RaceStatus.Cancelled) &&
          r.race.betsOpen === 0,
      )
      .sort((a, b) => Number(b.race.createdAt.toString()) - Number(a.race.createdAt.toString()))
      .slice(KEEP_REPLAYS, KEEP_REPLAYS + 3);
    for (const old of stale) await client.closeRace(old.publicKey).catch(() => undefined);

    const slotMs = await measureSlotMs(client.er, 600);
    const { race } = await client.createRace({
      lazerId,
      totalTicks,
      tickMs: TICK_MS,
      minTickSlots: minTickSlots(TICK_MS, slotMs),
      leverage,
      feeNano: 2000,
      entryFee: new BN(entryFee),
      maxRacers,
    });
    return Response.json({ race: race.toBase58() });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
