"use client";

import Link from "next/link";
import { RaceForm } from "@/components/RaceForm";
import { RaceStatus } from "@/lib/chain/constants";
import { feedById } from "@/lib/chain/feeds";
import { ago, sol } from "@/lib/format";
import { usePolled } from "@/lib/hooks";
import { LANES, nameOf } from "@/lib/looks";
import { useChain } from "@/lib/wallet";

export default function RacesPage() {
  const chain = useChain();
  const races = usePolled(chain ? () => chain.client.allRaces() : null, 5000, []);
  const all = (races.data ?? [])
    .slice()
    .sort((a, b) => Number(b.race.createdAt.toString()) - Number(a.race.createdAt.toString()));

  const live = all.filter((r) => r.delegated || r.race.status === RaceStatus.Live || r.race.status === RaceStatus.Finished);
  const open = all.filter((r) => !r.delegated && r.race.status === RaceStatus.Open);
  const done = all.filter((r) => !r.delegated && r.race.status === RaceStatus.Settled).slice(0, 12);

  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 lg:grid-cols-[1fr_22rem]">
      <div className="min-w-0">
        <h1 className="text-5xl">Races</h1>
        <p className="mt-3 max-w-prose text-chalk">
          A race is a short stretch of a live market. Enter a creature, or just back one, and watch them trade it out.
        </p>

        <Section title="Running now" empty="Nothing is running right now." loading={races.loading}>
          {live.map((r) => (
            <RaceRow key={r.publicKey.toBase58()} entry={r} />
          ))}
        </Section>
        <Section title="Taking entries" empty="No race is open. Open one and invite the house stable." loading={races.loading}>
          {open.map((r) => (
            <RaceRow key={r.publicKey.toBase58()} entry={r} />
          ))}
        </Section>
        <Section title="Results" empty="No race has finished yet." loading={races.loading}>
          {done.map((r) => (
            <RaceRow key={r.publicKey.toBase58()} entry={r} />
          ))}
        </Section>
        {races.error && <p className="mt-4 text-sm text-silk">Could not refresh the race list: {races.error}</p>}
      </div>
      <aside className="lg:sticky lg:top-20 lg:self-start">
        <RaceForm />
      </aside>
    </div>
  );
}

function Section({
  title,
  empty,
  loading,
  children,
}: {
  title: string;
  empty: string;
  loading: boolean;
  children: React.ReactNode[];
}) {
  return (
    <section className="mt-8">
      <h2 className="text-2xl">{title}</h2>
      {children.length ? (
        <ul className="mt-3 space-y-2">{children}</ul>
      ) : (
        <p className="mt-2 text-chalk">{loading ? "Loading…" : empty}</p>
      )}
    </section>
  );
}

type Entry = NonNullable<ReturnType<typeof usePolled<Awaited<ReturnType<NonNullable<ReturnType<typeof useChain>>["client"]["allRaces"]>>>>["data"]>[number];

function RaceRow({ entry }: { entry: Entry }) {
  const { race, publicKey, delegated } = entry;
  const feed = feedById(race.lazerId);
  const seconds = Math.round((race.totalTicks * race.tickMs) / 1000);
  const settled = race.status === RaceStatus.Settled;
  const winner = settled ? race.racers[race.winner] : null;
  const state = settled
    ? "Result"
    : race.status === RaceStatus.Live
      ? "Running"
      : delegated
        ? "In the gate"
        : race.status === RaceStatus.Finished
          ? "Confirming"
          : `${race.racerCount} of ${race.maxRacers} in`;
  return (
    <li>
      <Link
        href={`/race/${publicKey.toBase58()}`}
        className="panel grid grid-cols-[auto_1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3 hover:border-tote"
      >
        <span className="font-display text-2xl">{feed?.symbol ?? "?"}</span>
        <span className="min-w-0">
          <span className="block truncate font-semibold">
            {seconds} seconds at {race.leverage}x
            {winner && <span className="font-normal text-chalk">, won by {nameOf(winner.genome)}</span>}
          </span>
          <span className="flex items-center gap-1 text-sm text-chalk">
            {Array.from({ length: race.racerCount }, (_, i) => (
              <span key={i} className="h-3 w-3 rounded-sm border border-ink" style={{ background: LANES[i].bg }} />
            ))}
            <span className="ml-1">{ago(Number(race.createdAt.toString()))}</span>
          </span>
        </span>
        <span className="text-right">
          <span className="tabular block font-display text-xl text-tote">{sol(Number(race.pot.toString()))} SOL</span>
          <span className={`text-sm ${race.status === RaceStatus.Live ? "text-silk" : "text-chalk"}`}>{state}</span>
        </span>
      </Link>
    </li>
  );
}
