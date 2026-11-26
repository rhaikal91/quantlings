"use client";

import BN from "bn.js";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { sound } from "@/lib/audio";
import { measureSlotMs, minTickSlots } from "@/lib/chain/client";
import { FEEDS } from "@/lib/chain/feeds";
import { explain, sol } from "@/lib/format";
import { ENTRY_PRESETS, LENGTH_PRESETS, LEVERAGE_PRESETS } from "@/lib/racedata";
import { useChain } from "@/lib/wallet";

const TICK_MS = 250;

export function RaceForm() {
  const chain = useChain();
  const router = useRouter();
  const [lazerId, setLazerId] = useState(FEEDS[0].id);
  const [ticks, setTicks] = useState<number>(LENGTH_PRESETS[0].ticks);
  const [leverage, setLeverage] = useState<number>(LEVERAGE_PRESETS[1].value);
  const [entry, setEntry] = useState<number>(ENTRY_PRESETS[2]);
  const [field, setField] = useState(4);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = async () => {
    if (!chain) return;
    setBusy(true);
    setError(null);
    try {
      sound.play("stamp", 0.7);
      let race: string;
      if (chain.mode === "guest") {
        // the house hosts the race, so a guest wallet never locks up rent
        const res = await fetch("/api/races", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ lazerId, totalTicks: ticks, leverage, entryFee: entry, maxRacers: field }),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? "The race office could not open a race");
        race = body.race;
      } else {
        const slotMs = await measureSlotMs(chain.client.er, 800);
        const created = await chain.client.createRace({
          lazerId,
          totalTicks: ticks,
          tickMs: TICK_MS,
          minTickSlots: minTickSlots(TICK_MS, slotMs),
          leverage,
          feeNano: 2000,
          entryFee: new BN(entry),
          maxRacers: field,
        });
        race = created.race.toBase58();
      }
      chain.refresh();
      router.push(`/race/${race}`);
    } catch (e) {
      setError(explain(e));
      setBusy(false);
    }
  };

  const note = LEVERAGE_PRESETS.find((p) => p.value === leverage)?.note;

  return (
    <form
      className="ticket p-5"
      onSubmit={(e) => {
        e.preventDefault();
        open();
      }}
    >
      <h2 className="text-2xl">Open a race</h2>

      <label className="label mt-4" htmlFor="arena">Market to trade</label>
      <select id="arena" className="field" value={lazerId} onChange={(e) => setLazerId(Number(e.target.value))}>
        {FEEDS.map((f) => (
          <option key={f.id} value={f.id}>
            {f.symbol} ({f.temper})
          </option>
        ))}
      </select>

      <fieldset className="mt-4">
        <legend className="label">Length</legend>
        <div className="flex flex-wrap gap-2">
          {LENGTH_PRESETS.map((p) => (
            <Choice key={p.ticks} checked={ticks === p.ticks} onChange={() => setTicks(p.ticks)} name="length">
              {p.label}, {p.note}
            </Choice>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-4">
        <legend className="label">Stakes for the creatures</legend>
        <div className="flex flex-wrap gap-2">
          {LEVERAGE_PRESETS.map((p) => (
            <Choice key={p.value} checked={leverage === p.value} onChange={() => setLeverage(p.value)} name="leverage">
              {p.label}
            </Choice>
          ))}
        </div>
        <p className="mt-1 text-sm">{note}</p>
      </fieldset>

      <fieldset className="mt-4">
        <legend className="label">Entry fee per creature</legend>
        <div className="flex flex-wrap gap-2">
          {ENTRY_PRESETS.map((v) => (
            <Choice key={v} checked={entry === v} onChange={() => setEntry(v)} name="entry">
              {v ? `${sol(v)} SOL` : "Free"}
            </Choice>
          ))}
        </div>
      </fieldset>

      <label className="label mt-4" htmlFor="field">Stalls</label>
      <select id="field" className="field" value={field} onChange={(e) => setField(Number(e.target.value))}>
        {[2, 3, 4, 5, 6].map((n) => (
          <option key={n} value={n}>
            {n} creatures
          </option>
        ))}
      </select>

      {error && <p role="alert" className="mt-3 font-semibold text-[#b3261e]">{error}</p>}
      <button type="submit" className="btn mt-5 w-full" disabled={busy || !chain?.ready}>
        {busy ? "Opening…" : "Open race"}
      </button>
      <p className="mt-2 text-sm">
        {chain?.mode === "wallet"
          ? "Opening a race from your own wallet reserves about 0.034 SOL of rent for its on-chain replay. You get it back when you close the race."
          : "The house hosts races for guest wallets, so opening one is free."}
      </p>
    </form>
  );
}

function Choice({
  checked,
  onChange,
  name,
  children,
}: {
  checked: boolean;
  onChange: () => void;
  name: string;
  children: React.ReactNode;
}) {
  return (
    <label
      className={`cursor-pointer rounded border-2 border-ink px-3 py-2 text-sm font-semibold has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-tote ${
        checked ? "bg-ink text-rail" : "bg-[#fffaf0] text-ink"
      }`}
    >
      <input type="radio" name={name} className="sr-only" checked={checked} onChange={onChange} />
      {children}
    </label>
  );
}
