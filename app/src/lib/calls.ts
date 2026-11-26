"use client";

import { useEffect, useRef, useState } from "react";
import { sound } from "./audio";
import { leaderOf, type Series } from "./racedata";

export type Phase = "waiting" | "running" | "finished";

/**
 * The race caller: watches the field tick by tick, plays the bell, crowd and
 * announcer lines, and returns one line of commentary for the page.
 */
export function useRaceCalls(s: Series | null, phase: Phase) {
  const prev = useRef({ n: 0, leader: -1, kos: new Set<number>(), stretch: false, done: false });
  const [line, setLine] = useState("");

  useEffect(() => {
    if (!s) return;
    const p = prev.current;
    const n = s.equity.length;
    if (n < p.n) {
      prev.current = { n: 0, leader: -1, kos: new Set(), stretch: false, done: false };
      sound.stopAll();
      return;
    }
    if (phase === "waiting") return;

    if (p.n === 0 && n > 0 && n < s.total) {
      sound.play("bell", 0.6);
      sound.call("call_off");
      sound.loop("crowd", 0.22);
      setLine("And they're off.");
    }

    s.racers.forEach((r, i) => {
      if (r.koTick && !p.kos.has(i)) {
        p.kos.add(i);
        if (p.n > 0) {
          sound.play("ko", 0.7);
          sound.call("call_ko");
        }
        setLine(`${r.name} is liquidated.`);
      }
    });

    const leader = leaderOf(s);
    if (leader >= 0 && leader !== p.leader && p.leader >= 0 && n > 8 && n < s.total) {
      sound.play("lead", 0.45);
      sound.call("call_leader");
      setLine(`${s.racers[leader].name} takes the lead.`);
    }

    if (!p.stretch && n >= s.total * 0.75 && n < s.total) {
      p.stretch = true;
      sound.call("call_stretch");
      sound.loop("tense", 0.28);
      setLine("Down the stretch they come.");
    }

    p.leader = leader;
    p.n = n;

    if (phase === "finished" && !p.done && n > 0) {
      p.done = true;
      sound.stopAll();
      const last = s.equity[n - 1];
      const alive = s.racers.map((r, i) => (r.koTick ? -1 : last[i])).sort((a, b) => b - a);
      const margin = alive.length > 1 && alive[1] >= 0 ? (alive[0] - alive[1]) * 100 : 100;
      sound.play("win", 0.6);
      sound.call(margin < 2 ? "call_photo" : "call_finish");
      if (leader >= 0) {
        setLine(
          margin < 2
            ? `Photo finish. ${s.racers[leader].name} by ${margin.toFixed(1)} points.`
            : `${s.racers[leader].name} wins it.`,
        );
      }
    }
  }, [s, phase]);

  useEffect(() => () => sound.stopAll(), []);

  return line;
}
