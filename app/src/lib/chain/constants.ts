import { PublicKey } from "@solana/web3.js";

export const PROGRAM_ID = new PublicKey("Lpv4K8Yb6EqKd5dFqF6dwnbNvGSqiceqPLLe3NYDc45");

/** Solana devnet (base layer): hatching, breeding, joining, settlement. */
export const BASE_RPC = process.env.NEXT_PUBLIC_BASE_RPC ?? "https://rpc.magicblock.app/devnet";

/**
 * The rollup races run in. Pinned to one of the validators the program
 * allows (ALLOWED_VALIDATORS in the program) rather than left to the router.
 */
export const ER_RPC = process.env.NEXT_PUBLIC_ER_RPC ?? "https://devnet-as.magicblock.app";
export const ER_VALIDATOR = new PublicKey(
  process.env.NEXT_PUBLIC_ER_VALIDATOR ?? "MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57",
);

export const ORACLE_PROGRAM_ID = new PublicKey("PriCems5tHihc6UDXDjzjeawomAwBduWMGAi8ZUjppd");
export const VRF_PROGRAM_ID = new PublicKey("Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz");
export const VRF_QUEUE = new PublicKey("Cuj97ggrhhidhbu39TijNVqE74xvKJ69gDervRUXAxGh");
export const SLOT_HASHES = new PublicKey("SysvarS1otHashes111111111111111111111111111");

export const GENOME_LEN = 48;
export const MAX_RACERS = 6;
export const MAX_TICKS = 240;
export const EQ_START = 1_000_000;

export const HATCH_FEE = 2_000_000;
export const BREED_FEE = 4_000_000;
export const MAX_BREEDS = 6;
export const MIN_BET = 1_000_000;

export const RaceStatus = {
  Open: 0,
  Live: 1,
  Finished: 2,
  Settled: 3,
  Cancelled: 4,
} as const;

export const CreatureStatus = { Incubating: 0, Ready: 1 } as const;
