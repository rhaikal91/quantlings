"use client";

import type { PublicKey } from "@solana/web3.js";
import Link from "next/link";
import { useState } from "react";
import { CreatureCard } from "@/components/CreatureCard";
import { Portrait } from "@/components/Portrait";
import { sound } from "@/lib/audio";
import { BREED_FEE, HATCH_FEE, MAX_BREEDS } from "@/lib/chain/constants";
import { creaturePda } from "@/lib/chain/pdas";
import { explain, sol } from "@/lib/format";
import { useMyCreatures } from "@/lib/hooks";
import { nameOf } from "@/lib/looks";
import { STYLES, traitsOf } from "@/lib/traits";
import { useChain } from "@/lib/wallet";

const EGG = new Array(48).fill(0);

export default function PaddockPage() {
  const chain = useChain();
  const mine = useMyCreatures();
  const [busy, setBusy] = useState<"hatch" | "breed" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newborn, setNewborn] = useState<{ address: PublicKey; genome: number[] } | null>(null);
  const [pair, setPair] = useState<string[]>([]);

  const creatures = (mine.data ?? [])
    .slice()
    .sort((a, b) => Number(b.account.requestedAt.toString()) - Number(a.account.requestedAt.toString()));
  const ready = creatures.filter((c) => c.account.status === 1);
  const selected = pair.map((k) => ready.find((c) => c.publicKey.toBase58() === k)).filter(Boolean) as typeof ready;
  const breedFee =
    selected.length === 2
      ? BREED_FEE * (1 + Math.max(selected[0].account.breedCount, selected[1].account.breedCount))
      : BREED_FEE;

  const reveal = async (address: PublicKey) => {
    const client = chain!.client;
    let born;
    try {
      born = await client.waitForCreature(address, 30_000);
    } catch {
      // the oracle missed it: ask once more
      await client.retryHatch(address).catch(() => undefined);
      born = await client.waitForCreature(address, 40_000);
    }
    sound.play("hatch", 0.8);
    sound.call("call_hatch");
    setNewborn({ address, genome: Array.from(born.genome) });
    mine.reload();
    chain!.refresh();
  };

  const hatch = async () => {
    if (!chain) return;
    setBusy("hatch");
    setError(null);
    setNewborn(null);
    try {
      const { creature } = await chain.client.hatch();
      mine.reload();
      await reveal(creature);
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(null);
    }
  };

  const breed = async () => {
    if (!chain || selected.length !== 2) return;
    setBusy("breed");
    setError(null);
    setNewborn(null);
    try {
      const { creature } = await chain.client.breed(selected[0].publicKey, selected[1].publicKey);
      setPair([]);
      mine.reload();
      const client = chain.client;
      let born;
      try {
        born = await client.waitForCreature(creature, 30_000);
      } catch {
        await client.retryBreed(creature, selected[0].publicKey, selected[1].publicKey).catch(() => undefined);
        born = await client.waitForCreature(creature, 40_000);
      }
      sound.play("hatch", 0.8);
      setNewborn({ address: creature, genome: Array.from(born.genome) });
      mine.reload();
      chain.refresh();
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(null);
    }
  };

  const toggle = (key: string) =>
    setPair((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p.slice(-1), key]));

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
        <div>
          <h1 className="text-5xl">Your paddock</h1>
          <p className="mt-3 max-w-prose text-chalk">
            Each Quantling hatches with a random 48-gene genome drawn by a verifiable randomness oracle. 37 of
            those genes are the weights of the net that does its trading. Nobody, including you, gets to pick them.
          </p>
        </div>

        <div className="ticket p-5">
          <div className="flex items-center gap-4">
            <Portrait genome={busy === "hatch" ? EGG : newborn?.genome ?? EGG} className={`w-28 flex-none ${newborn && !busy ? "pop" : ""}`} />
            <div className="min-w-0">
              {newborn && !busy ? (
                <>
                  <p className="text-sm">Say hello to</p>
                  <p className="font-display text-2xl leading-tight">{nameOf(newborn.genome)}</p>
                  <p className="text-sm">
                    A {STYLES[traitsOf(newborn.genome).style].label.toLowerCase()}.{" "}
                    <Link href={`/creature/${newborn.address.toBase58()}`} className="underline">
                      Look inside its head
                    </Link>
                  </p>
                </>
              ) : busy ? (
                <>
                  <p className="font-display text-2xl leading-tight">{busy === "hatch" ? "Hatching…" : "Breeding…"}</p>
                  <p className="text-sm">Waiting for the randomness oracle to answer on-chain.</p>
                </>
              ) : (
                <>
                  <p className="font-display text-2xl leading-tight">A fresh egg</p>
                  <p className="text-sm">{sol(HATCH_FEE)} SOL plus rent for its account.</p>
                </>
              )}
            </div>
          </div>
          <button type="button" className="btn mt-4 w-full" disabled={busy !== null || !chain?.ready} onClick={hatch}>
            {busy === "hatch" ? "Hatching…" : newborn ? "Hatch another" : "Hatch a Quantling"}
          </button>
          {error && <p role="alert" className="mt-3 font-semibold text-[#b3261e]">{error}</p>}
        </div>
      </div>

      {ready.length >= 2 && (
        <div className="panel mt-8 flex flex-wrap items-center justify-between gap-4 p-4">
          <div className="max-w-prose">
            <h2 className="text-2xl">Breed two of them</h2>
            <p className="mt-1 text-sm text-chalk">
              The child inherits whole neurons from one parent or the other, then a few genes mutate. Select two
              creatures below. Each can breed {MAX_BREEDS} times.
            </p>
          </div>
          <button type="button" className="btn" disabled={selected.length !== 2 || busy !== null} onClick={breed}>
            {busy === "breed"
              ? "Breeding…"
              : selected.length === 2
                ? `Breed ${nameOf(selected[0].account.genome)} with ${nameOf(selected[1].account.genome)} for ${sol(breedFee)} SOL`
                : `Select ${2 - selected.length} more`}
          </button>
        </div>
      )}

      <section className="mt-8">
        {creatures.length ? (
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {creatures.map((c) => {
              const key = c.publicKey.toBase58();
              const canBreed = c.account.status === 1 && c.account.breedCount < MAX_BREEDS && ready.length >= 2;
              return (
                <li key={key}>
                  <CreatureCard
                    address={c.publicKey}
                    creature={c.account}
                    selected={pair.includes(key)}
                    onSelect={canBreed ? () => toggle(key) : undefined}
                    selectLabel={pair.includes(key) ? "Selected to breed" : "Select to breed"}
                  >
                    {c.account.status === 0 && (
                      <button
                        type="button"
                        className="btn btn-sm btn-quiet"
                        onClick={async () => {
                          setError(null);
                          try {
                            if (c.account.kind === 0) await chain!.client.retryHatch(c.publicKey);
                            else {
                              await chain!.client.retryBreed(
                                c.publicKey,
                                creaturePda(c.account.parentA),
                                creaturePda(c.account.parentB),
                              );
                            }
                            mine.reload();
                          } catch (e) {
                            setError(explain(e));
                          }
                        }}
                      >
                        Ask the oracle again
                      </button>
                    )}
                  </CreatureCard>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-chalk">
            {mine.loading ? "Looking for your creatures…" : "Your paddock is empty. Hatch your first Quantling above, then take it to the races."}
          </p>
        )}
      </section>

      {ready.length > 0 && (
        <p className="mt-8">
          <Link href="/races" className="btn">Take them to the races</Link>
        </p>
      )}
    </div>
  );
}
