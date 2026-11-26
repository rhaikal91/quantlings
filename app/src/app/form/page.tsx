"use client";

import Link from "next/link";
import { useState } from "react";
import { record } from "@/components/CreatureCard";
import { Portrait } from "@/components/Portrait";
import { short, signed, sol } from "@/lib/format";
import { usePolled } from "@/lib/hooks";
import { nameOf } from "@/lib/looks";
import { STYLES, traitsOf } from "@/lib/traits";
import { useChain } from "@/lib/wallet";

export default function FormGuidePage() {
  const chain = useChain();
  const all = usePolled(chain ? () => chain.client.allCreatures() : null, 10_000, []);
  const [onlySale, setOnlySale] = useState(false);

  const rows = (all.data ?? [])
    .filter((c) => c.account.status === 1)
    .filter((c) => !onlySale || Number(c.account.price.toString()) > 0)
    .sort(
      (a, b) =>
        b.account.wins - a.account.wins ||
        Number(b.account.totalPnlBps.toString()) - Number(a.account.totalPnlBps.toString()),
    );

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-5xl">Form guide</h1>
      <p className="mt-3 max-w-prose text-chalk">
        Every creature and its record. Results are written by the program when a race settles, so a creature&apos;s
        form cannot be faked, and it travels with the creature when it is sold.
      </p>
      <label className="mt-5 inline-flex cursor-pointer items-center gap-2">
        <input type="checkbox" className="h-5 w-5 accent-[var(--color-tote)]" checked={onlySale} onChange={(e) => setOnlySale(e.target.checked)} />
        Only show creatures for sale
      </label>

      {rows.length ? (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[44rem] border-collapse text-left">
            <thead className="text-sm text-chalk">
              <tr className="border-b-2 border-hedge">
                <th scope="col" className="py-2 pr-3 font-normal">Creature</th>
                <th scope="col" className="py-2 pr-3 font-normal">Style</th>
                <th scope="col" className="py-2 pr-3 font-normal">Record</th>
                <th scope="col" className="py-2 pr-3 text-right font-normal">Average</th>
                <th scope="col" className="py-2 pr-3 text-right font-normal">Earned</th>
                <th scope="col" className="py-2 pr-3 font-normal">Owner</th>
                <th scope="col" className="py-2 text-right font-normal">Price</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const a = c.account;
                const price = Number(a.price.toString());
                const mine = chain?.address ? a.owner.equals(chain.address) : false;
                return (
                  <tr key={c.publicKey.toBase58()} className="border-b border-hedge/60">
                    <td className="py-2 pr-3">
                      <Link href={`/creature/${c.publicKey.toBase58()}`} className="flex items-center gap-3">
                        <Portrait genome={a.genome} className="w-12 flex-none" />
                        <span className="link font-display text-lg">{nameOf(a.genome)}</span>
                      </Link>
                    </td>
                    <td className="py-2 pr-3">{STYLES[traitsOf(a.genome).style].label}</td>
                    <td className="tabular py-2 pr-3">{record(a)}</td>
                    <td className="tabular py-2 pr-3 text-right">
                      {a.races ? `${signed(Number(a.totalPnlBps.toString()) / a.races / 100)}%` : ""}
                    </td>
                    <td className="tabular py-2 pr-3 text-right">{sol(Number(a.earnings.toString()))}</td>
                    <td className="tabular py-2 pr-3 text-chalk">{mine ? "you" : short(a.owner, 3)}</td>
                    <td className="tabular py-2 text-right">
                      {price > 0 ? <span className="text-tote">{sol(price)} SOL</span> : <span className="text-chalk">not listed</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-6 text-chalk">
          {all.loading ? "Reading the stud book…" : onlySale ? "Nothing is for sale right now." : "No creatures have hatched yet."}
        </p>
      )}
    </div>
  );
}
