"use client";

export type SoundName =
  | "bell"
  | "bugle"
  | "crowd"
  | "flip"
  | "ko"
  | "win"
  | "hatch"
  | "coin"
  | "lead"
  | "stamp"
  | "tense"
  | "call_off"
  | "call_stretch"
  | "call_leader"
  | "call_ko"
  | "call_neck"
  | "call_finish"
  | "call_turn"
  | "call_photo"
  | "call_riders"
  | "call_official"
  | "call_hatch";

const MUTE_KEY = "quantlings.muted";

class Sound {
  private cache = new Map<string, HTMLAudioElement>();
  private loops = new Map<string, HTMLAudioElement>();
  private listeners = new Set<() => void>();
  private lastCall = 0;
  muted = false;

  constructor() {
    if (typeof window !== "undefined") {
      try {
        this.muted = localStorage.getItem(MUTE_KEY) === "1";
      } catch {
        // default to sound on
      }
    }
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  snapshot = () => this.muted;

  setMuted(muted: boolean) {
    this.muted = muted;
    try {
      localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
    } catch {
      // not persisted
    }
    for (const a of this.loops.values()) a.muted = muted;
    this.listeners.forEach((fn) => fn());
  }

  private element(name: SoundName) {
    let el = this.cache.get(name);
    if (!el) {
      el = new Audio(`/audio/${name}.mp3`);
      el.preload = "auto";
      this.cache.set(name, el);
    }
    return el;
  }

  preload(names: SoundName[]) {
    if (typeof window === "undefined") return;
    names.forEach((n) => this.element(n));
  }

  play(name: SoundName, volume = 1) {
    if (typeof window === "undefined" || this.muted) return;
    const el = this.element(name).cloneNode(true) as HTMLAudioElement;
    el.volume = volume;
    el.play().catch(() => {
      // autoplay is blocked until the visitor interacts with the page
    });
  }

  /** Announcer lines never talk over each other. */
  call(name: SoundName, volume = 0.9) {
    const now = Date.now();
    if (now - this.lastCall < 2600) return;
    this.lastCall = now;
    this.play(name, volume);
  }

  loop(name: SoundName, volume = 0.4) {
    if (typeof window === "undefined" || this.loops.has(name)) return;
    const el = new Audio(`/audio/${name}.mp3`);
    el.loop = true;
    el.volume = volume;
    el.muted = this.muted;
    this.loops.set(name, el);
    el.play().catch(() => {
      this.loops.delete(name);
    });
  }

  stop(name: SoundName) {
    const el = this.loops.get(name);
    if (!el) return;
    el.pause();
    this.loops.delete(name);
  }

  stopAll() {
    for (const name of Array.from(this.loops.keys())) this.stop(name as SoundName);
  }
}

export const sound = new Sound();
