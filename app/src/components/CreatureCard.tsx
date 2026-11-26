import Link from "next/link";
import type { PublicKey } from "@solana/web3.js";
import type { CreatureAccount } from "@/lib/chain/client";
import { sol } from "@/lib/format";
import { nameOf } from "@/lib/looks";
import { STYLES, traitsOf } from "@/lib/traits";
import { Portrait } from "./Portrait";

export function record(c: CreatureAccount): string {
  if (!c.races) return "Unraced";
  return `${c.races} ${c.races === 1 ? "start" : "starts"}, ${c.wins} ${c.wins === 1 ? "win" : "wins"}`;
}

type Props = {
  address: PublicKey;
  creature: CreatureAccount;
  selected?: boolean;
  onSelect?: () => void;
  selectLabel?: string;
  children?: React.ReactNode;
};

export function CreatureCard({ address, creature, selected, onSelect, selectLabel, children }: Props) {
  const ready = creature.status === 1;
  const style = ready ? STYLES[traitsOf(creature.genome).style] : null;
  const price = Number(creature.price.toString());
  return (
    <article
      className={`panel flex flex-col p-3 ${selected ? "border-tote outline outline-2 outline-tote" : ""}`}
    >
      <Portrait genome={creature.genome} className="mx-auto w-full max-w-44" />
      {ready ? (
        <>
          <h3 className="mt-2 truncate text-xl">
            <Link href={`/creature/${address.toBase58()}`} className="link">
              {nameOf(creature.genome)}
            </Link>
          </h3>
          <p className="text-sm text-chalk">
            {style!.label}
            {creature.generation > 0 ? `, generation ${creature.generation}` : ""}
          </p>
          <p className="tabular mt-1 text-sm">{record(creature)}</p>
          {price > 0 && <p className="tabular text-sm text-tote">For sale at {sol(price)} SOL</p>}
        </>
      ) : (
        <>
          <h3 className="mt-2 text-xl">Incubating</h3>
          <p className="text-sm text-chalk">Waiting for its genome from the randomness oracle.</p>
        </>
      )}
      <div className="mt-auto flex flex-wrap gap-2 pt-3">
        {onSelect && ready && (
          <button type="button" className={`btn btn-sm ${selected ? "" : "btn-quiet"}`} aria-pressed={selected} onClick={onSelect}>
            {selectLabel ?? (selected ? "Selected" : "Select")}
          </button>
        )}
        {children}
      </div>
    </article>
  );
}
