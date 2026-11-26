"use client";

import type { PublicKey } from "@solana/web3.js";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CreatureAccount, RaceAccount } from "./chain/client";
import { RaceStatus } from "./chain/constants";
import { decodeFeed, feedAddress, feedById } from "./chain/feeds";
import { useChain } from "./wallet";

export type Loaded<T> = { data: T | null; loading: boolean; error: string | null; reload: () => void };

/** Poll an async source. Keeps the last good value across failures. */
export function usePolled<T>(load: (() => Promise<T>) | null, everyMs: number, deps: unknown[]): Loaded<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const loader = useRef(load);
  loader.current = load;

  useEffect(() => {
    if (!loader.current) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const run = async () => {
      try {
        const value = await loader.current!();
        if (stop) return;
        setData(value);
        setError(null);
      } catch (e) {
        if (!stop) setError((e as Error).message);
      } finally {
        if (!stop) {
          setLoading(false);
          if (everyMs > 0) timer = setTimeout(run, everyMs);
        }
      }
    };
    run();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [everyMs, nonce, load === null, ...deps]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { data, loading, error, reload };
}

export type Owned = { publicKey: PublicKey; account: CreatureAccount };

export function useMyCreatures() {
  const chain = useChain();
  const address = chain?.address ?? null;
  return usePolled<Owned[]>(
    chain && address ? () => chain.client.creaturesOf(address) : null,
    6000,
    [address?.toBase58()],
  );
}

export type RaceView = { race: RaceAccount; delegated: boolean };

/**
 * Follows one race wherever it lives. While it is delegated the rollup
 * account is streamed over a websocket, with polling as a safety net; on the
 * base layer it is polled.
 */
export function useRace(address: PublicKey | null) {
  const chain = useChain();
  const [view, setView] = useState<RaceView | null>(null);
  const [missing, setMissing] = useState(false);
  const client = chain?.client ?? null;
  const key = address?.toBase58();

  useEffect(() => {
    if (!client || !address) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    let sub: number | null = null;
    let delegated = false;
    let live = false;

    // Never step backwards. Between the rollup releasing a finished race and
    // the commit landing on Solana, the base account still holds the state
    // from before delegation; showing that would bounce a finished race back
    // to its lobby for a moment.
    const accept = (race: RaceAccount, isDelegated: boolean) => {
      if (stop) return;
      setView((prev) => {
        if (prev && (race.status < prev.race.status || (race.status === prev.race.status && race.tick < prev.race.tick))) {
          return prev;
        }
        return { race, delegated: isDelegated };
      });
    };

    const subscribe = () => {
      if (sub !== null) return;
      try {
        sub = client.er.onAccountChange(
          address,
          (info) => {
            try {
              accept(client.decodeRace(info.data), true);
            } catch {
              // ignore frames that are not a race account
            }
          },
          "processed",
        );
      } catch {
        sub = null;
      }
    };
    const unsubscribe = () => {
      if (sub === null) return;
      client.er.removeAccountChangeListener(sub).catch(() => undefined);
      sub = null;
    };

    const poll = async () => {
      try {
        const found = await client.race(address);
        if (stop) return;
        if (!found) setMissing(true);
        else {
          setMissing(false);
          delegated = found.delegated;
          live = found.race.status === RaceStatus.Live;
          accept(found.race, found.delegated);
          if (delegated) subscribe();
          else unsubscribe();
        }
      } catch {
        // transient RPC failure: try again on the next poll
      }
      if (!stop) timer = setTimeout(poll, delegated ? (live ? 1200 : 900) : 2500);
    };
    poll();

    return () => {
      stop = true;
      clearTimeout(timer);
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, key]);

  return { view, missing };
}

/** Live oracle price for an arena, polled from the rollup. */
export function useFeedPrice(lazerId: number | null, everyMs = 500) {
  const chain = useChain();
  const [history, setHistory] = useState<number[]>([]);
  const er = chain?.client.er ?? null;

  useEffect(() => {
    if (!er || lazerId === null) return;
    const feed = feedById(lazerId);
    if (!feed) return;
    setHistory([]);
    let stop = false;
    const address = feedAddress(lazerId);
    const run = async () => {
      try {
        const info = await er.getAccountInfo(address, "processed");
        const px = info ? decodeFeed(info.data, feed.exponent) : null;
        if (px && !stop) setHistory((h) => [...h.slice(-119), px.price]);
      } catch {
        // skip this sample
      }
      if (!stop) setTimeout(run, everyMs);
    };
    run();
    return () => {
      stop = true;
    };
  }, [er, lazerId, everyMs]);

  return history;
}
