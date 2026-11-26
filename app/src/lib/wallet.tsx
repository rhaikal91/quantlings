"use client";

import { getWallets } from "@wallet-standard/app";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { Connection, Keypair, PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { KeypairSigner, QuantlingsClient, READ_ONLY, type TxSigner } from "./chain/client";
import { ER_RPC } from "./chain/constants";

const GUEST_KEY = "quantlings.guest";
const LOW_BALANCE = 20_000_000;

type SignFeature = {
  signTransaction(
    ...inputs: { account: WalletAccount; transaction: Uint8Array; chain?: string }[]
  ): Promise<{ signedTransaction: Uint8Array }[]>;
};
type ConnectFeature = { connect(): Promise<{ accounts: readonly WalletAccount[] }> };

function standardSigner(wallet: Wallet, account: WalletAccount): TxSigner {
  const feature = wallet.features["solana:signTransaction"] as SignFeature;
  const sign = async <T extends Transaction | VersionedTransaction>(tx: T): Promise<T> => {
    const bytes =
      tx instanceof VersionedTransaction
        ? tx.serialize()
        : tx.serialize({ requireAllSignatures: false, verifySignatures: false });
    const [out] = await feature.signTransaction({
      account,
      transaction: bytes,
      chain: "solana:devnet",
    });
    return (
      tx instanceof VersionedTransaction
        ? VersionedTransaction.deserialize(out.signedTransaction)
        : Transaction.from(out.signedTransaction)
    ) as T;
  };
  return {
    publicKey: new PublicKey(account.address),
    signTransaction: sign,
    signAllTransactions: (txs) => Promise.all(txs.map(sign)),
  };
}

function loadGuest(): Keypair {
  try {
    const saved = localStorage.getItem(GUEST_KEY);
    if (saved) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(saved)));
  } catch {
    // fall through to a fresh key
  }
  const kp = Keypair.generate();
  try {
    localStorage.setItem(GUEST_KEY, JSON.stringify(Array.from(kp.secretKey)));
  } catch {
    // storage unavailable: the guest key lasts for this tab only
  }
  return kp;
}

type Chain = {
  /** False until the browser wallet state has loaded. */
  ready: boolean;
  client: QuantlingsClient;
  address: PublicKey | null;
  mode: "guest" | "wallet";
  walletName: string | null;
  balance: number | null;
  funding: boolean;
  /** Set when the guest faucet could not top the wallet up. */
  faucetNote: string | null;
  wallets: Wallet[];
  refresh: () => Promise<void>;
  connectWallet: (wallet: Wallet) => Promise<void>;
  useGuest: () => void;
};

const ChainContext = createContext<Chain | null>(null);

export function ChainProvider({ children }: { children: ReactNode }) {
  const connections = useMemo(() => {
    if (typeof window === "undefined") return null;
    return {
      base: new Connection(`${window.location.origin}/api/rpc`, "confirmed"),
      er: new Connection(ER_RPC, {
        commitment: "confirmed",
        wsEndpoint: ER_RPC.replace(/^http/, "ws"),
      }),
    };
  }, []);

  const [signer, setSigner] = useState<TxSigner | null>(null);
  const [mode, setMode] = useState<"guest" | "wallet">("guest");
  const [walletName, setWalletName] = useState<string | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [funding, setFunding] = useState(false);
  const [faucetNote, setFaucetNote] = useState<string | null>(null);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const fundedFor = useRef<string | null>(null);

  useEffect(() => {
    setSigner(new KeypairSigner(loadGuest()));
    const registry = getWallets();
    const usable = () =>
      registry
        .get()
        .filter((w) => "solana:signTransaction" in w.features && "standard:connect" in w.features);
    setWallets(usable());
    const off = registry.on("register", () => setWallets(usable()));
    return off;
  }, []);

  const client = useMemo(() => {
    if (!connections) return null;
    return new QuantlingsClient(connections.base, connections.er, signer ?? READ_ONLY);
  }, [connections, signer]);

  const refresh = useCallback(async () => {
    if (!connections || !signer) return;
    try {
      setBalance(await connections.base.getBalance(signer.publicKey, "confirmed"));
    } catch {
      // keep the last known balance
    }
  }, [connections, signer]);

  // Guest wallets are topped up from the devnet faucet the first time they
  // run low, so a new visitor can hatch and race without owning any SOL.
  useEffect(() => {
    if (!connections || !signer) return;
    let cancelled = false;
    (async () => {
      const lamports = await connections.base.getBalance(signer.publicKey, "confirmed").catch(() => null);
      if (cancelled || lamports === null) return;
      setBalance(lamports);
      const address = signer.publicKey.toBase58();
      if (mode !== "guest" || lamports >= LOW_BALANCE || fundedFor.current === address) return;
      fundedFor.current = address;
      setFunding(true);
      try {
        const res = await fetch("/api/faucet", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ address }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          if (!cancelled && lamports < 5_000_000) {
            setFaucetNote(body.error ?? "The guest faucet could not top up this wallet.");
          }
          return;
        }
        setFaucetNote(null);
        for (let i = 0; i < 12 && !cancelled; i++) {
          await new Promise((r) => setTimeout(r, 1000));
          const next = await connections.base.getBalance(signer.publicKey, "confirmed").catch(() => null);
          if (next !== null && next > lamports) {
            setBalance(next);
            break;
          }
        }
      } finally {
        if (!cancelled) setFunding(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [connections, signer, mode]);

  const connectWallet = useCallback(async (wallet: Wallet) => {
    const { accounts } = await (wallet.features["standard:connect"] as ConnectFeature).connect();
    if (!accounts.length) throw new Error("The wallet did not share an account");
    setBalance(null);
    setSigner(standardSigner(wallet, accounts[0]));
    setMode("wallet");
    setWalletName(wallet.name);
  }, []);

  const useGuest = useCallback(() => {
    setBalance(null);
    setSigner(new KeypairSigner(loadGuest()));
    setMode("guest");
    setWalletName(null);
  }, []);

  const value = useMemo<Chain | null>(() => {
    if (!client) return null;
    return {
      ready: signer !== null,
      client,
      address: signer?.publicKey ?? null,
      mode,
      walletName,
      balance,
      funding,
      faucetNote,
      wallets,
      refresh,
      connectWallet,
      useGuest,
    };
  }, [client, signer, mode, walletName, balance, funding, faucetNote, wallets, refresh, connectWallet, useGuest]);

  return <ChainContext.Provider value={value}>{children}</ChainContext.Provider>;
}

/** Null during server rendering and the first client render. */
export function useChain(): Chain | null {
  return useContext(ChainContext);
}
