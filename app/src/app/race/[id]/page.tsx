"use client";

import { PublicKey } from "@solana/web3.js";
import BN from "bn.js";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Portrait } from "@/components/Portrait";
import { RaceTrack } from "@/components/RaceTrack";
import { Sparkline } from "@/components/Sparkline";
import { ToteBoard } from "@/components/ToteBoard";
import { sound } from "@/lib/audio";
import { useRaceCalls, type Phase } from "@/lib/calls";
import { measureSlotMs, minTickSlots } from "@/lib/chain/client";
import { MIN_BET, RaceStatus } from "@/lib/chain/constants";
import { feedById } from "@/lib/chain/feeds";
import { explain, explorer, ordinal, short, signed, sol } from "@/lib/format";
import { useFeedPrice, useMyCreatures, usePolled, useRace } from "@/lib/hooks";
import { LANES, nameOf } from "@/lib/looks";
import { payoutOf, seriesOf } from "@/lib/racedata";
import { STYLES, traitsOf } from "@/lib/traits";
import { useChain } from "@/lib/wallet";

function parse(id: string | undefined): PublicKey | null {
  try {
    return id ? new PublicKey(id) : null;
  } catch {
    return null;
  }
}

export default function RacePage() {
  const { id } = useParams<{ id: string }>();
  const address = useMemo(() => parse(id), [id]);
  const router = useRouter();
  const chain = useChain();
  const { view, missing } = useRace(address);
  const mine = useMyCreatures();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState(0);
  const [stake, setStake] = useState("0.01");
  const [entrant, setEntrant] = useState("");
  const [replay, setReplay] = useState<number | null>(null);
  const [houseKey, setHouseKey] = useState<string | null>(null);
  const keeperAt = useRef(0);
  const lastTickAt = useRef({ tick: -1, at: Date.now() });

  const race = view?.race ?? null;
  const status = race?.status ?? -1;
  const feed = race ? feedById(race.lazerId) : undefined;
  const me = chain?.address ?? null;

  const myBet = usePolled(
    chain && address && me ? () => chain.client.bet(address, me) : null,
    5000,
    [address?.toBase58(), me?.toBase58(), status],
  );

  const livePrices = useFeedPrice(status === RaceStatus.Open && race ? race.lazerId : null, 500);

  const phase: Phase =
    replay !== null
      ? replay >= (race?.tick ?? 0) ? "finished" : "running"
      : status === RaceStatus.Live
        ? "running"
        : status >= RaceStatus.Finished && status !== RaceStatus.Cancelled
          ? "finished"
          : "waiting";

  const series = useMemo(() => (race ? seriesOf(race, replay ?? undefined) : null), [race, replay]);
  // a settled race opened cold should not replay its sounds
  const cold = useRef(true);
  useEffect(() => {
    if (status === RaceStatus.Open || status === RaceStatus.Live) cold.current = false;
  }, [status]);
  const line = useRaceCalls(cold.current && replay === null ? null : series, phase);

  // replay clock
  useEffect(() => {
    if (replay === null || !race) return;
    if (replay >= race.tick) return;
    const t = setTimeout(() => setReplay((r) => (r === null ? r : r + 1)), race.tickMs);
    return () => clearTimeout(t);
  }, [replay, race]);

  // Ask the keeper to commit, settle and pay out once the race is over, and to
  // nudge the race along if the crank stops.
  useEffect(() => {
    if (!race || !address) return;
    const now = Date.now();
    if (race.tick !== lastTickAt.current.tick) lastTickAt.current = { tick: race.tick, at: now };
    const stalled = status === RaceStatus.Live && now - lastTickAt.current.at > race.tickMs * 4 + 2500;
    const needsSettling =
      status === RaceStatus.Finished || (status === RaceStatus.Settled && race.betsOpen > 0);
    if ((stalled || needsSettling) && now - keeperAt.current > 12_000) {
      keeperAt.current = now;
      fetch("/api/keeper", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ race: address.toBase58() }),
      }).catch(() => undefined);
    }
  }, [race, status, address, view]);

  useEffect(() => {
    sound.preload(["bell", "crowd", "call_off", "lead", "ko", "win", "call_finish", "tense"]);
    fetch("/api/house")
      .then((r) => r.json())
      .then((b) => setHouseKey(b.address ?? null))
      .catch(() => undefined);
  }, []);

  if (!address) return <Shell><p>That is not a valid race address.</p></Shell>;
  if (missing) {
    return (
      <Shell>
        <h1 className="text-4xl">Race not found</h1>
        <p className="mt-3 text-chalk">It may have been closed by its creator.</p>
        <Link href="/races" className="btn mt-6">See all races</Link>
      </Shell>
    );
  }
  if (!race || !chain || !series) return <Shell><p className="text-chalk">Loading the race card…</p></Shell>;

  const client = chain.client;
  const count = race.racerCount;
  const seats = race.maxRacers - count;
  const isCreator = me ? race.creator.equals(me) : false;
  // races opened for guests are hosted by the house, which also starts them
  const hosted = houseKey !== null && race.creator.toBase58() === houseKey;
  const entryFee = Number(race.entryFee.toString());
  const pot = Number(race.pot.toString());
  const betTotal = Number(race.betTotal.toString());
  const seconds = Math.round((race.totalTicks * race.tickMs) / 1000);
  const entered = new Set(race.racers.slice(0, count).map((r) => r.creature.toBase58()));
  const available = (mine.data ?? []).filter(
    (c) => c.account.status === 1 && !entered.has(c.publicKey.toBase58()),
  );
  const split = payoutOf(pot, count);

  const act = async (label: string, fn: () => Promise<unknown>) => {
    setError(null);
    setBusy(label);
    try {
      await fn();
      chain.refresh();
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(null);
    }
  };

  const post = async (path: string, body: unknown) => {
    const res = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error ?? "The race office did not answer");
    return json;
  };

  const start = () =>
    act("Starting", async () => {
      sound.play("bugle", 0.5);
      if (hosted && !isCreator && !view!.delegated) {
        setBusy("Handing the race to the rollup");
        await post("/api/start", { race: address.toBase58() });
        return;
      }
      if (!view!.delegated) {
        setBusy("Handing the race to the rollup");
        await client.delegateRace(address);
        await client.waitForDelegation(address);
      }
      setBusy("Arming at the live price");
      await client.startRace(address, race.lazerId, true);
    });

  const runItBack = () =>
    act("Opening a new race", async () => {
      let next: string;
      if (chain.mode === "guest") {
        const body = await post("/api/races", {
          lazerId: race.lazerId,
          totalTicks: race.totalTicks,
          leverage: race.leverage,
          entryFee: Number(race.entryFee.toString()),
          maxRacers: race.maxRacers,
        });
        next = body.race;
      } else {
        const slotMs = await measureSlotMs(client.er, 800);
        const created = await client.createRace({
          lazerId: race.lazerId,
          totalTicks: race.totalTicks,
          tickMs: race.tickMs,
          minTickSlots: minTickSlots(race.tickMs, slotMs),
          leverage: race.leverage,
          feeNano: race.feeNano,
          entryFee: new BN(race.entryFee.toString()),
          maxRacers: race.maxRacers,
        });
        next = created.race.toBase58();
      }
      router.push(`/race/${next}`);
    });

  const rows = series.racers.map((r, i) => {
    const n = series.equity.length;
    return {
      lane: i,
      name: r.name,
      equity: n ? series.equity[n - 1][i] : 1,
      position: n ? series.position[n - 1][i] : 0,
      out: r.koTick > 0,
      mine: me ? race.racers[i].owner.equals(me) : false,
    };
  });

  const showTrack = status === RaceStatus.Live || status >= RaceStatus.Finished;

  return (
    <Shell>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <p className="text-chalk">
            <Link href="/races" className="link">Races</Link> / {short(address)}
          </p>
          <h1 className="mt-1 text-4xl sm:text-5xl">
            {feed?.symbol ?? "?"} {seconds >= 60 ? "Classic" : "Sprint"}
          </h1>
        </div>
        <dl className="flex flex-wrap gap-x-7 gap-y-2 text-sm">
          <Fact term="Length" value={`${seconds} seconds`} />
          <Fact term="Leverage" value={`${race.leverage}x`} />
          <Fact term="Entry" value={entryFee ? `${sol(entryFee)} SOL` : "Free"} />
          <Fact term="Pot" value={`${sol(pot)} SOL`} strong />
          {betTotal > 0 && <Fact term="Bets" value={`${sol(betTotal)} SOL`} />}
        </dl>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded border-2 border-silk bg-turf-deep px-3 py-2 text-rail">
          {error}
        </p>
      )}

      {showTrack ? (
        <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_20rem]">
          <div className="min-w-0">
            <div className="panel overflow-hidden p-2 sm:p-3">
              <p aria-live="polite" className="min-h-7 px-1 pb-1 font-display text-lg text-tote">
                {status === RaceStatus.Live && series.equity.length === 0 ? "They're in the gate." : line}
              </p>
              <RaceTrack
                racers={series.racers}
                equity={series.equity}
                position={series.position}
                price={series.price}
                total={series.total}
                tickMs={series.tickMs}
                symbol={feed?.symbol ?? ""}
                finished={phase === "finished"}
              />
            </div>
            <p className="mt-2 text-sm text-chalk">
              Each line is a creature&apos;s equity. The arrow at its head shows whether it is long or short right
              now, and how hard. Nobody is steering: every move comes from the creature&apos;s own net, run on-chain{" "}
              {Math.round(1000 / race.tickMs)} times a second.
            </p>
          </div>

          <div className="flex flex-col gap-4">
            <ToteBoard rows={rows} live={status === RaceStatus.Live && replay === null} />

            {status === RaceStatus.Finished && (
              <div className="panel p-4">
                <p className="font-display text-xl">Confirming on Solana…</p>
                <p className="mt-1 text-sm text-chalk">
                  The rollup is committing the result back to the base layer. The pot is paid as soon as it lands.
                </p>
              </div>
            )}

            {status === RaceStatus.Settled && (
              <div className="ticket p-4">
                <p className="font-display text-2xl">Official result</p>
                <ol className="mt-3 space-y-2">
                  {race.racers
                    .slice(0, count)
                    .map((r, i) => ({ r, i }))
                    .sort((a, b) => a.r.rank - b.r.rank)
                    .map(({ r, i }) => {
                      const prize = r.rank === 1 ? split.first : r.rank === 2 ? split.second : 0;
                      return (
                        <li key={i} className="grid grid-cols-[2.6rem_2rem_1fr] items-start gap-x-2">
                          <span className="font-display text-lg leading-8">{ordinal(r.rank)}</span>
                          <span className="cloth" style={{ background: LANES[i].bg, color: LANES[i].fg }}>{i + 1}</span>
                          <span className="min-w-0">
                            <Link href={`/creature/${r.creature.toBase58()}`} className="block truncate font-semibold underline decoration-2 underline-offset-2">
                              {nameOf(r.genome)}
                            </Link>
                            <span className="tabular block text-sm">
                              {r.koTick ? "liquidated" : `${signed((Number(r.equity.toString()) / 1e6 - 1) * 100)}%`}
                              {prize > 0 && <strong>, won {sol(prize)} SOL</strong>}
                            </span>
                          </span>
                        </li>
                      );
                    })}
                </ol>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" className="btn btn-sm" onClick={() => { cold.current = false; setReplay(0); }}>
                    Watch the replay
                  </button>
                  {replay !== null && (
                    <button type="button" className="btn btn-sm btn-rail" onClick={() => setReplay(null)}>
                      Skip to the end
                    </button>
                  )}
                </div>
                <p className="mt-3 text-sm">
                  Every tick of this race is stored in{" "}
                  <a className="underline" href={explorer("address", address.toBase58())} target="_blank" rel="noreferrer">
                    its Solana account
                  </a>
                  , so the replay is the on-chain record.
                </p>
              </div>
            )}

            {status === RaceStatus.Settled && (
              <button
                type="button"
                className="btn"
                disabled={busy !== null}
                onClick={runItBack}
              >
                {busy ?? "Run it back with the same rules"}
              </button>
            )}
          </div>
        </div>
      ) : status === RaceStatus.Cancelled ? (
        <p className="mt-8 text-chalk">This race was cancelled and every entry fee was refunded.</p>
      ) : (
        <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_20rem]">
          <div className="min-w-0">
            <div className="panel p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-2xl">The field</h2>
                <p className="text-sm text-chalk">
                  {count} of {race.maxRacers} stalls filled
                </p>
              </div>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {race.racers.slice(0, count).map((r, i) => {
                  const t = traitsOf(r.genome);
                  const backed = Number(race.betPools[i].toString());
                  return (
                    <li key={i} className="flex items-center gap-3 rounded border border-hedge bg-turf p-2">
                      <Portrait genome={r.genome} lane={i} className="w-20 flex-none" />
                      <div className="min-w-0">
                        <Link href={`/creature/${r.creature.toBase58()}`} className="link block truncate font-display text-lg">
                          {nameOf(r.genome)}
                        </Link>
                        <p className="text-sm text-chalk">
                          {STYLES[t.style].label}
                          {me && r.owner.equals(me) ? ", yours" : `, owner ${short(r.owner, 3)}`}
                        </p>
                        {backed > 0 && <p className="text-sm text-tote">{sol(backed)} SOL backing it</p>}
                      </div>
                    </li>
                  );
                })}
                {Array.from({ length: seats }, (_, k) => (
                  <li key={`e${k}`} className="grid min-h-24 place-items-center rounded border border-dashed border-hedge text-chalk">
                    Stall {count + k + 1} is empty
                  </li>
                ))}
              </ul>
            </div>

            <div className="panel mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 p-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-chalk">They will trade this market</p>
                <p className="font-display text-2xl">
                  {feed?.name}{" "}
                  <span className="tote text-xl">
                    {livePrices.length ? `$${livePrices[livePrices.length - 1].toPrecision(6)}` : ""}
                  </span>
                </p>
              </div>
              <Sparkline values={livePrices} className="h-14 w-56 max-w-full" />
            </div>
          </div>

          <div className="flex flex-col gap-4">
            {view!.delegated ? (
              <div className="panel p-4">
                <p className="font-display text-xl">In the gate</p>
                <p className="mt-1 text-sm text-chalk">The race is on the rollup and ready to start.</p>
                <button type="button" className="btn mt-3 w-full" disabled={busy !== null} onClick={start}>
                  {busy ?? "Start the race"}
                </button>
              </div>
            ) : (
              <>
                {seats > 0 && (
                  <div className="panel p-4">
                    <h2 className="text-xl">Enter a creature</h2>
                    {available.length ? (
                      <>
                        <label className="label mt-3" htmlFor="entrant">Your creature</label>
                        <select
                          id="entrant"
                          className="field"
                          value={entrant || available[0].publicKey.toBase58()}
                          onChange={(e) => setEntrant(e.target.value)}
                        >
                          {available.map((c) => (
                            <option key={c.publicKey.toBase58()} value={c.publicKey.toBase58()}>
                              {nameOf(c.account.genome)} ({STYLES[traitsOf(c.account.genome).style].label})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn mt-3 w-full"
                          disabled={busy !== null}
                          onClick={() =>
                            act("Entering", async () => {
                              sound.play("stamp", 0.7);
                              await client.joinRace(address, new PublicKey(entrant || available[0].publicKey.toBase58()));
                              mine.reload();
                            })
                          }
                        >
                          {busy === "Entering" ? "Entering…" : entryFee ? `Enter for ${sol(entryFee)} SOL` : "Enter for free"}
                        </button>
                      </>
                    ) : (
                      <p className="mt-2 text-sm text-chalk">
                        {mine.data?.length
                          ? "All your creatures are already in this race."
                          : "You have no creatures yet."}{" "}
                        <Link href="/paddock" className="link text-rail">Hatch one in the paddock</Link>.
                      </p>
                    )}
                    <button
                      type="button"
                      className="btn btn-quiet mt-3 w-full"
                      disabled={busy !== null}
                      onClick={() =>
                        act("Inviting rivals", async () => {
                          await post("/api/rivals", { race: address.toBase58(), count: Math.min(seats, 3) });
                        })
                      }
                    >
                      {busy === "Inviting rivals" ? "Rivals are walking over…" : "Invite rivals from the house stable"}
                    </button>
                  </div>
                )}

                {count > 0 && (
                  <div className="ticket p-4">
                    <p className="font-display text-xl">Betting slip</p>
                    {myBet.data ? (
                      <p className="mt-2">
                        You have {sol(Number(myBet.data.amount.toString()))} SOL on{" "}
                        <strong>{nameOf(race.racers[myBet.data.pick].genome)}</strong> to win.
                      </p>
                    ) : (
                      <p className="mt-1 text-sm">Winner takes the pool, split by stake.</p>
                    )}
                    <label className="label mt-3" htmlFor="pick">To win</label>
                    <select
                      id="pick"
                      className="field"
                      value={myBet.data ? myBet.data.pick : pick}
                      disabled={!!myBet.data}
                      onChange={(e) => setPick(Number(e.target.value))}
                    >
                      {race.racers.slice(0, count).map((r, i) => (
                        <option key={i} value={i}>
                          {i + 1}. {nameOf(r.genome)}
                        </option>
                      ))}
                    </select>
                    <label className="label mt-3" htmlFor="stake">Stake in SOL</label>
                    <input
                      id="stake"
                      className="field tabular"
                      inputMode="decimal"
                      value={stake}
                      onChange={(e) => setStake(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn mt-3 w-full"
                      disabled={busy !== null || !(Number(stake) * 1e9 >= MIN_BET)}
                      onClick={() =>
                        act("Placing bet", async () => {
                          sound.play("stamp", 0.7);
                          await client.placeBet(
                            address,
                            myBet.data ? myBet.data.pick : pick,
                            new BN(Math.round(Number(stake) * 1e9)),
                          );
                          myBet.reload();
                        })
                      }
                    >
                      {busy === "Placing bet" ? "Placing…" : "Place bet"}
                    </button>
                  </div>
                )}

                <div className="panel p-4">
                  {isCreator || hosted || seats === 0 ? (
                    <>
                      <button type="button" className="btn w-full" disabled={busy !== null || count === 0} onClick={start}>
                        {busy && busy !== "Entering" && busy !== "Placing bet" && busy !== "Inviting rivals" ? `${busy}…` : "Start the race"}
                      </button>
                      <p className="mt-2 text-sm text-chalk">
                        {count === 0
                          ? "Enter at least one creature first."
                          : count === 1
                            ? "With one runner this is a practice lap: no pot, no record."
                            : "Entries and bets close when the race starts."}
                      </p>
                    </>
                  ) : (
                    <p className="text-sm text-chalk">
                      The creator ({short(race.creator, 3)}) starts this race. It also starts on its own once every
                      stall is filled and anyone presses start.
                    </p>
                  )}
                  {isCreator && (
                    <button
                      type="button"
                      className="link mt-3 text-sm text-chalk"
                      disabled={busy !== null}
                      onClick={() =>
                        act("Cancelling", async () => {
                          await client.cancelRace(address, race);
                        })
                      }
                    >
                      Cancel and refund entries
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-6xl px-4 py-8">{children}</div>;
}

function Fact({ term, value, strong }: { term: string; value: string; strong?: boolean }) {
  return (
    <div>
      <dt className="text-chalk">{term}</dt>
      <dd className={`tabular ${strong ? "font-display text-2xl text-tote" : "text-lg font-semibold"}`}>{value}</dd>
    </div>
  );
}
