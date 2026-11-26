"use client";

import { PublicKey } from "@solana/web3.js";
import BN from "bn.js";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Brain } from "@/components/Brain";
import { Portrait } from "@/components/Portrait";
import { TraitBars } from "@/components/TraitBars";
import { sound } from "@/lib/audio";
import { creaturePda } from "@/lib/chain/pdas";
import { explain, explorer, short, signed, sol } from "@/lib/format";
import { usePolled } from "@/lib/hooks";
import { nameOf } from "@/lib/looks";
import { STYLES, traitsOf } from "@/lib/traits";
import { useChain } from "@/lib/wallet";

export default function CreaturePage() {
  const { id } = useParams<{ id: string }>();
  const address = useMemo(() => {
    try {
      return new PublicKey(id);
    } catch {
      return null;
    }
  }, [id]);
  const chain = useChain();
  const loaded = usePolled(
    chain && address ? () => chain.client.creature(address) : null,
    6000,
    [address?.toBase58()],
  );
  const [price, setPrice] = useState("0.05");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const c = loaded.data;
  const parents = usePolled(
    chain && c && c.generation > 0
      ? async () => {
          const [a, b] = [creaturePda(c.parentA), creaturePda(c.parentB)];
          const [pa, pb] = await Promise.all([chain.client.creature(a), chain.client.creature(b)]);
          return [
            { address: a, creature: pa },
            { address: b, creature: pb },
          ];
        }
      : null,
    0,
    [c?.id.toString()],
  );

  if (!address) return <Shell><p>That is not a valid creature address.</p></Shell>;
  if (!c) {
    return (
      <Shell>
        <p className="text-chalk">{loaded.loading ? "Fetching the creature…" : "No creature lives at this address."}</p>
      </Shell>
    );
  }

  const ready = c.status === 1;
  const isMine = chain?.address ? c.owner.equals(chain.address) : false;
  const listed = Number(c.price.toString());
  const t = ready ? traitsOf(c.genome) : null;

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      loaded.reload();
      chain?.refresh();
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell>
      <div className="grid gap-8 md:grid-cols-[18rem_1fr]">
        <div>
          <Portrait genome={c.genome} className="w-full max-w-72" />
          {ready && (
            <div className="mt-4">
              {listed > 0 ? (
                <div className="ticket p-4">
                  <p className="text-sm">For sale</p>
                  <p className="font-display text-3xl">{sol(listed)} SOL</p>
                  {isMine ? (
                    <button type="button" className="btn btn-rail mt-3 w-full" disabled={busy} onClick={() => act(() => chain!.client.listCreature(address, new BN(0)))}>
                      Take it off the market
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn mt-3 w-full"
                      disabled={busy || !chain?.ready}
                      onClick={() =>
                        act(async () => {
                          sound.play("coin", 0.7);
                          await chain!.client.buyCreature(address, c.owner, new BN(c.price.toString()));
                        })
                      }
                    >
                      {busy ? "Buying…" : "Buy this creature"}
                    </button>
                  )}
                </div>
              ) : isMine ? (
                <form
                  className="panel p-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    act(() => chain!.client.listCreature(address, new BN(Math.round(Number(price) * 1e9))));
                  }}
                >
                  <label className="label" htmlFor="price">Sell it for (SOL)</label>
                  <input id="price" className="field tabular" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
                  <button type="submit" className="btn mt-3 w-full" disabled={busy || !(Number(price) > 0)}>
                    List for sale
                  </button>
                </form>
              ) : null}
              {error && <p role="alert" className="mt-2 text-sm text-silk">{error}</p>}
            </div>
          )}
        </div>

        <div className="min-w-0">
          <p className="text-chalk">
            {ready ? STYLES[t!.style].label : "Egg"}
            {c.generation > 0 ? `, generation ${c.generation}` : ready ? ", hatched from the wild" : ""}
          </p>
          <h1 className="mt-1 text-5xl">{ready ? nameOf(c.genome) : "Incubating"}</h1>
          {ready && <p className="mt-3 max-w-prose text-lg">{STYLES[t!.style].blurb}</p>}
          <p className="mt-2 text-sm text-chalk">
            Owned by {isMine ? "you" : short(c.owner)}.{" "}
            <a className="link" href={explorer("address", address.toBase58())} target="_blank" rel="noreferrer">
              See its account on Solana
            </a>
          </p>

          {ready && (
            <>
              <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
                <Stat term="Starts" value={String(c.races)} />
                <Stat term="Wins" value={String(c.wins)} />
                <Stat term="Liquidated" value={String(c.kos)} />
                <Stat term="Earned" value={`${sol(Number(c.earnings.toString()))} SOL`} />
                <Stat term="Average result" value={c.races ? `${signed(Number(c.totalPnlBps.toString()) / c.races / 100)}%` : "none yet"} />
                <Stat term="Best result" value={c.races ? `${signed(c.bestPnlBps / 100)}%` : "none yet"} />
                <Stat term="In the money" value={c.races ? `${c.podiums} of ${c.races}` : "none yet"} />
                <Stat term="Bred" value={`${c.breedCount} times`} />
              </dl>

              <div className="mt-8 grid gap-6 lg:grid-cols-2">
                <section className="panel p-4">
                  <h2 className="text-2xl">Temperament</h2>
                  <p className="mb-4 mt-1 text-sm text-chalk">
                    Measured by showing its net a fixed set of situations and watching what it does.
                  </p>
                  <TraitBars traits={t!} />
                </section>
                <section className="panel p-4">
                  <h2 className="text-2xl">Its brain</h2>
                  <p className="mb-2 mt-1 text-sm text-chalk">
                    37 genes wire eight inputs to one decision. Thick lines matter most; green pushes it long,
                    red short.
                  </p>
                  <Brain genome={c.genome} />
                </section>
              </div>

              {c.generation > 0 && parents.data && (
                <section className="mt-8">
                  <h2 className="text-2xl">Parents</h2>
                  <ul className="mt-3 flex flex-wrap gap-4">
                    {parents.data.map((p) =>
                      p.creature ? (
                        <li key={p.address.toBase58()}>
                          <Link href={`/creature/${p.address.toBase58()}`} className="panel flex items-center gap-3 p-2 pr-4 hover:border-tote">
                            <Portrait genome={p.creature.genome} className="w-16" />
                            <span>
                              <span className="block font-display text-lg">{nameOf(p.creature.genome)}</span>
                              <span className="text-sm text-chalk">{STYLES[traitsOf(p.creature.genome).style].label}</span>
                            </span>
                          </Link>
                        </li>
                      ) : null,
                    )}
                  </ul>
                </section>
              )}

              <details className="mt-8">
                <summary className="cursor-pointer text-chalk">Raw genome</summary>
                <p className="tabular mt-2 break-all text-sm text-chalk">{Array.from(c.genome).join(" ")}</p>
              </details>
            </>
          )}
        </div>
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-6xl px-4 py-8">{children}</div>;
}

function Stat({ term, value }: { term: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-chalk">{term}</dt>
      <dd className="tabular font-display text-2xl">{value}</dd>
    </div>
  );
}
