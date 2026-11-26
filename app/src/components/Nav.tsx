"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { sound } from "@/lib/audio";
import { explain, short, sol } from "@/lib/format";
import { useChain } from "@/lib/wallet";

const LINKS = [
  { href: "/races", label: "Races" },
  { href: "/paddock", label: "Paddock" },
  { href: "/form", label: "Form guide" },
];

export function Nav() {
  const path = usePathname();
  const chain = useChain();
  const muted = useSyncExternalStore(sound.subscribe, sound.snapshot, () => false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !menu.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <header className="sticky top-0 z-40 border-b-2 border-ink bg-turf-deep">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 sm:gap-x-5">
        <Link href="/" className="mr-auto font-display text-2xl leading-none text-tote sm:mr-0">
          Quantlings
        </Link>
        <nav className="order-last flex w-full items-center gap-1 sm:order-none sm:w-auto sm:flex-1" aria-label="Main">
          {LINKS.map((l) => {
            const active = path === l.href || path.startsWith(`${l.href}/`) || (l.href === "/races" && path.startsWith("/race/"));
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={`whitespace-nowrap rounded px-3 py-2 font-semibold ${
                  active ? "bg-rail text-ink" : "text-rail hover:bg-infield"
                }`}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          className="btn btn-quiet btn-sm px-2"
          aria-pressed={!muted}
          aria-label={muted ? "Turn sound on" : "Turn sound off"}
          title={muted ? "Sound is off" : "Sound is on"}
          onClick={() => sound.setMuted(!muted)}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" />
            {muted ? <path d="M17 9l5 6M22 9l-5 6" /> : <path d="M16.5 8.5a5 5 0 010 7M19.5 6a8.5 8.5 0 010 12" />}
          </svg>
        </button>

        <div className="relative" ref={menu}>
          <button
            type="button"
            className="btn btn-rail btn-sm tabular whitespace-nowrap"
            aria-expanded={open}
            aria-haspopup="menu"
            onClick={() => setOpen((v) => !v)}
          >
            {!chain?.ready ? (
              "Wallet"
            ) : (
              <>
                <span>{chain.mode === "guest" ? "Guest" : chain.walletName}</span>
                <span className="font-normal">
                  {chain.funding ? "topping up…" : chain.balance === null ? "…" : `${sol(chain.balance, 2)} SOL`}
                </span>
              </>
            )}
          </button>
          {open && chain?.ready && (
            <div role="menu" className="panel absolute right-0 mt-2 w-72 p-3 shadow-[4px_4px_0_var(--color-ink)]">
              <p className="text-sm text-chalk">
                {chain.mode === "guest"
                  ? "You are playing with a guest wallet kept in this browser. It is topped up with devnet SOL automatically."
                  : `Connected to ${chain.walletName}.`}
              </p>
              <p className="tabular mt-2 break-all text-sm">{chain.address && short(chain.address, 8)}</p>
              <div className="mt-3 flex flex-col gap-2">
                {chain.wallets.map((w) => (
                  <button
                    key={w.name}
                    type="button"
                    role="menuitem"
                    className="btn btn-quiet btn-sm justify-start"
                    onClick={async () => {
                      setError(null);
                      try {
                        await chain.connectWallet(w);
                        setOpen(false);
                      } catch (e) {
                        setError(explain(e));
                      }
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {w.icon && <img src={w.icon} alt="" className="h-5 w-5 rounded" />}
                    Connect {w.name}
                  </button>
                ))}
                {chain.wallets.length === 0 && (
                  <p className="text-sm text-chalk">No Solana wallet extension was found in this browser.</p>
                )}
                {chain.mode === "wallet" && (
                  <button
                    type="button"
                    role="menuitem"
                    className="btn btn-quiet btn-sm justify-start"
                    onClick={() => {
                      chain.useGuest();
                      setOpen(false);
                    }}
                  >
                    Switch to the guest wallet
                  </button>
                )}
              </div>
              {error && <p className="mt-2 text-sm text-silk">{error}</p>}
            </div>
          )}
        </div>
      </div>
      {chain?.mode === "guest" && chain.faucetNote && (
        <p role="status" className="border-t border-ink bg-silk px-4 py-2 text-center text-sm text-rail">
          {chain.faucetNote} Send devnet SOL to {chain.address?.toBase58()} or connect a devnet wallet to keep playing.
        </p>
      )}
    </header>
  );
}
