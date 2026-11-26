import { PublicKey } from "@solana/web3.js";
import BN from "bn.js";
import { PROGRAM_ID } from "./constants";

const u64 = (id: BN) => id.toArrayLike(Buffer, "le", 8);

export const creaturePda = (id: BN) =>
  PublicKey.findProgramAddressSync([Buffer.from("creature"), u64(id)], PROGRAM_ID)[0];

export const racePda = (id: BN) =>
  PublicKey.findProgramAddressSync([Buffer.from("race"), u64(id)], PROGRAM_ID)[0];

export const vaultPda = (race: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("vault"), race.toBuffer()], PROGRAM_ID)[0];

export const betPda = (race: PublicKey, bettor: PublicKey) =>
  PublicKey.findProgramAddressSync(
    [Buffer.from("bet"), race.toBuffer(), bettor.toBuffer()],
    PROGRAM_ID,
  )[0];

export const treasuryPda = () =>
  PublicKey.findProgramAddressSync([Buffer.from("treasury")], PROGRAM_ID)[0];

/** Requester identity used for scoped VRF requests. */
export const programIdentityPda = () =>
  PublicKey.findProgramAddressSync([Buffer.from("identity")], PROGRAM_ID)[0];

/** Random 64-bit id for a new creature or race. */
export function randomId(): BN {
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  return new BN(Buffer.from(bytes), "le");
}
