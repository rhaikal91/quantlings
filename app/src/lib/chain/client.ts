import { AnchorProvider, BorshAccountsCoder, Program, type IdlAccounts } from "@coral-xyz/anchor";
import {
  DELEGATION_PROGRAM_ID,
  MAGIC_CONTEXT_ID,
  MAGIC_PROGRAM_ID,
  delegateBufferPdaFromDelegatedAccountAndOwnerProgram,
  delegationMetadataPdaFromDelegatedAccount,
  delegationRecordPdaFromDelegatedAccount,
} from "@magicblock-labs/ephemeral-rollups-sdk";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  VersionedTransaction,
  type AccountMeta,
} from "@solana/web3.js";
import BN from "bn.js";
import {
  BASE_RPC,
  ER_RPC,
  ER_VALIDATOR,
  PROGRAM_ID,
  RaceStatus,
  SLOT_HASHES,
  VRF_PROGRAM_ID,
  VRF_QUEUE,
} from "./constants";
import { feedAddress } from "./feeds";
import idl from "./idl/quantlings.json";
import type { Quantlings } from "./idl/quantlings";
import {
  betPda,
  creaturePda,
  programIdentityPda,
  racePda,
  randomId,
  treasuryPda,
  vaultPda,
} from "./pdas";

export type CreatureAccount = IdlAccounts<Quantlings>["creature"];
export type RaceAccount = IdlAccounts<Quantlings>["race"];
export type BetAccount = IdlAccounts<Quantlings>["bet"];

/** Anything that can sign: a browser wallet, or a local keypair. */
export interface TxSigner {
  publicKey: PublicKey;
  signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T>;
  signAllTransactions<T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]>;
}

export class KeypairSigner implements TxSigner {
  constructor(readonly keypair: Keypair) {}
  get publicKey() {
    return this.keypair.publicKey;
  }
  async signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T> {
    if (tx instanceof VersionedTransaction) tx.sign([this.keypair]);
    else tx.partialSign(this.keypair);
    return tx;
  }
  async signAllTransactions<T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]> {
    return Promise.all(txs.map((t) => this.signTransaction(t)));
  }
}

/** A signer that can only read. Used before a wallet is connected. */
export const READ_ONLY: TxSigner = {
  publicKey: PublicKey.default,
  signTransaction: async () => {
    throw new Error("Connect a wallet first");
  },
  signAllTransactions: async () => {
    throw new Error("Connect a wallet first");
  },
};

export type RaceParams = {
  lazerId: number;
  totalTicks: number;
  tickMs: number;
  minTickSlots: number;
  leverage: number;
  feeNano: number;
  entryFee: BN;
  maxRacers: number;
};

export function makeConnections(baseRpc = BASE_RPC, erRpc = ER_RPC) {
  return {
    base: new Connection(baseRpc, "confirmed"),
    er: new Connection(erRpc, { commitment: "confirmed", wsEndpoint: erRpc.replace(/^http/, "ws") }),
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Sends and confirms by polling signature status instead of a websocket
 * subscription, so it works through an HTTP-only RPC proxy and in browsers
 * that drop idle sockets. Errors carry the transaction logs so Anchor can
 * translate them into the program's own messages.
 */
class PollingProvider extends AnchorProvider {
  constructor(
    connection: Connection,
    wallet: TxSigner,
    private readonly pollMs: number,
    private readonly acceptProcessed: boolean,
  ) {
    super(connection, wallet, { commitment: "confirmed", preflightCommitment: "confirmed" });
  }

  async sendAndConfirm(
    tx: Transaction | VersionedTransaction,
    signers?: Keypair[],
    opts?: { skipPreflight?: boolean },
  ): Promise<string> {
    if (tx instanceof VersionedTransaction) throw new Error("Versioned transactions are not used here");
    const latest = await this.connection.getLatestBlockhash("confirmed");
    tx.feePayer = tx.feePayer ?? this.wallet.publicKey;
    tx.recentBlockhash = latest.blockhash;
    if (signers?.length) tx.partialSign(...signers);
    const signed = await this.wallet.signTransaction(tx);
    const signature = await this.connection.sendRawTransaction(signed.serialize(), {
      skipPreflight: opts?.skipPreflight ?? false,
      preflightCommitment: "confirmed",
      maxRetries: 3,
    });
    const deadline = Date.now() + 60_000;
    for (;;) {
      const status = (await this.connection.getSignatureStatuses([signature])).value[0];
      if (status) {
        if (status.err) {
          const detail = await this.connection
            .getTransaction(signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 })
            .catch(() => null);
          throw Object.assign(new Error(`Transaction failed: ${JSON.stringify(status.err)}`), {
            logs: detail?.meta?.logMessages ?? [],
            signature,
          });
        }
        const level = status.confirmationStatus;
        if (level === "confirmed" || level === "finalized" || (this.acceptProcessed && level)) {
          return signature;
        }
      }
      if (Date.now() > deadline) throw new Error("Timed out waiting for confirmation");
      await sleep(this.pollMs);
    }
  }
}

export class QuantlingsClient {
  readonly program: Program<Quantlings>;
  readonly programEr: Program<Quantlings>;

  constructor(
    readonly base: Connection,
    readonly er: Connection,
    readonly signer: TxSigner,
  ) {
    this.program = new Program<Quantlings>(
      idl as Quantlings,
      new PollingProvider(base, signer, 500, false),
    );
    this.programEr = new Program<Quantlings>(
      idl as Quantlings,
      new PollingProvider(er, signer, 120, true),
    );
  }

  get me() {
    return this.signer.publicKey;
  }

  // ------------------------------------------------------------------ reads

  async treasuryExists() {
    return (await this.base.getAccountInfo(treasuryPda())) !== null;
  }

  async creature(address: PublicKey) {
    return this.program.account.creature.fetchNullable(address);
  }

  async creaturesOf(owner: PublicKey) {
    return this.program.account.creature.all([
      { memcmp: { offset: 8, bytes: owner.toBase58() } },
    ]);
  }

  async allCreatures() {
    return this.program.account.creature.all();
  }

  /** Read a race from wherever it currently lives. */
  async race(address: PublicKey): Promise<{ race: RaceAccount; delegated: boolean } | null> {
    const info = await this.base.getAccountInfo(address);
    if (!info) return null;
    if (info.owner.equals(DELEGATION_PROGRAM_ID)) {
      const er = await this.er.getAccountInfo(address);
      if (er && er.owner.equals(PROGRAM_ID)) {
        return { race: this.program.coder.accounts.decode("race", er.data), delegated: true };
      }
      return { race: this.program.coder.accounts.decode("race", info.data), delegated: true };
    }
    return { race: this.program.coder.accounts.decode("race", info.data), delegated: false };
  }

  /** Every race account on the base layer, including those currently delegated. */
  async allRaces() {
    const size = this.program.account.race.size;
    const [own, delegated] = await Promise.all([
      this.base.getProgramAccounts(PROGRAM_ID, { filters: [{ dataSize: size }] }),
      this.base.getProgramAccounts(DELEGATION_PROGRAM_ID, { filters: [{ dataSize: size }] }),
    ]);
    const disc = (this.program.coder.accounts as BorshAccountsCoder).accountDiscriminator("race");
    const out: { publicKey: PublicKey; race: RaceAccount; delegated: boolean }[] = [];
    for (const [list, isDelegated] of [
      [own, false],
      [delegated, true],
    ] as const) {
      for (const a of list) {
        if (!a.account.data.subarray(0, 8).equals(disc)) continue;
        out.push({
          publicKey: a.pubkey,
          race: this.program.coder.accounts.decode("race", a.account.data),
          delegated: isDelegated,
        });
      }
    }
    return out;
  }

  decodeRace(data: Buffer): RaceAccount {
    return this.program.coder.accounts.decode("race", data);
  }

  async bet(race: PublicKey, bettor: PublicKey) {
    return this.program.account.bet.fetchNullable(betPda(race, bettor));
  }

  // -------------------------------------------------------------- creatures

  async initialize() {
    return this.program.methods
      .initialize()
      .accountsPartial({ admin: this.me, treasury: treasuryPda(), systemProgram: SystemProgram.programId })
      .rpc();
  }

  private vrfAccounts() {
    return {
      oracleQueue: VRF_QUEUE,
      programIdentity: programIdentityPda(),
      vrfProgram: VRF_PROGRAM_ID,
      slotHashes: SLOT_HASHES,
      systemProgram: SystemProgram.programId,
    };
  }

  private clientSeed() {
    return Math.floor(Math.random() * 256);
  }

  /** Request a new creature. Its genome arrives with the VRF callback. */
  async hatch() {
    const id = randomId();
    const creature = creaturePda(id);
    const signature = await this.program.methods
      .hatch(id, this.clientSeed())
      .accountsPartial({ payer: this.me, creature, treasury: treasuryPda(), ...this.vrfAccounts() })
      .rpc();
    return { id, creature, signature };
  }

  async retryHatch(creature: PublicKey) {
    return this.program.methods
      .retryHatch(this.clientSeed())
      .accountsPartial({ payer: this.me, creature, ...this.vrfAccounts() })
      .rpc();
  }

  async breed(parentA: PublicKey, parentB: PublicKey) {
    const id = randomId();
    const child = creaturePda(id);
    const signature = await this.program.methods
      .breed(id, this.clientSeed())
      .accountsPartial({
        payer: this.me,
        parentA,
        parentB,
        child,
        treasury: treasuryPda(),
        ...this.vrfAccounts(),
      })
      .rpc();
    return { id, creature: child, signature };
  }

  async retryBreed(child: PublicKey, parentA: PublicKey, parentB: PublicKey) {
    return this.program.methods
      .retryBreed(this.clientSeed())
      .accountsPartial({ payer: this.me, child, parentA, parentB, ...this.vrfAccounts() })
      .rpc();
  }

  /** Poll until the VRF callback has filled in the genome. */
  async waitForCreature(address: PublicKey, timeoutMs = 45_000): Promise<CreatureAccount> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const c = await this.creature(address);
      if (c && c.status === 1) return c;
      if (Date.now() > deadline) throw new Error("Timed out waiting for randomness");
      await sleep(700);
    }
  }

  async listCreature(creature: PublicKey, price: BN) {
    return this.program.methods
      .listCreature(price)
      .accountsPartial({ owner: this.me, creature })
      .rpc();
  }

  async buyCreature(creature: PublicKey, seller: PublicKey, price: BN) {
    return this.program.methods
      .buyCreature(price)
      .accountsPartial({
        buyer: this.me,
        creature,
        seller,
        treasury: treasuryPda(),
        systemProgram: SystemProgram.programId,
      })
      .rpc();
  }

  async transferCreature(creature: PublicKey, newOwner: PublicKey) {
    return this.program.methods
      .transferCreature(newOwner)
      .accountsPartial({ owner: this.me, creature })
      .rpc();
  }

  // ------------------------------------------------------------------ races

  async createRace(p: RaceParams) {
    const id = randomId();
    const race = racePda(id);
    const signature = await this.program.methods
      .createRace(
        id,
        p.lazerId,
        p.totalTicks,
        p.tickMs,
        p.minTickSlots,
        p.leverage,
        p.feeNano,
        p.entryFee,
        p.maxRacers,
      )
      .accountsPartial({
        creator: this.me,
        race,
        vault: vaultPda(race),
        systemProgram: SystemProgram.programId,
      })
      .rpc();
    return { id, race, signature };
  }

  async joinRace(race: PublicKey, creature: PublicKey) {
    return this.program.methods
      .joinRace()
      .accountsPartial({
        payer: this.me,
        creature,
        race,
        vault: vaultPda(race),
        systemProgram: SystemProgram.programId,
      })
      .rpc();
  }

  async placeBet(race: PublicKey, pick: number, lamports: BN) {
    return this.program.methods
      .placeBet(pick, lamports)
      .accountsPartial({
        bettor: this.me,
        race,
        vault: vaultPda(race),
        bet: betPda(race, this.me),
        systemProgram: SystemProgram.programId,
      })
      .rpc();
  }

  /** Base layer: hand the race to the rollup validator. */
  async delegateRace(race: PublicKey, validator: PublicKey = ER_VALIDATOR) {
    return this.program.methods
      .delegateRace()
      .accountsPartial({
        payer: this.me,
        race,
        bufferRace: delegateBufferPdaFromDelegatedAccountAndOwnerProgram(race, PROGRAM_ID),
        delegationRecordRace: delegationRecordPdaFromDelegatedAccount(race),
        delegationMetadataRace: delegationMetadataPdaFromDelegatedAccount(race),
        validator,
        ownerProgram: PROGRAM_ID,
        delegationProgram: DELEGATION_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .rpc();
  }

  /** Wait until the rollup has cloned the delegated race. */
  async waitForDelegation(race: PublicKey, timeoutMs = 30_000) {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const info = await this.er.getAccountInfo(race);
      if (info && info.owner.equals(PROGRAM_ID)) return;
      if (Date.now() > deadline) throw new Error("Rollup never picked up the race");
      await sleep(400);
    }
  }

  /** Rollup: arm the race and schedule the crank. */
  async startRace(race: PublicKey, lazerId: number, useCrank = true) {
    return this.programEr.methods
      .startRace(useCrank)
      .accountsPartial({
        payer: this.me,
        race,
        feed: feedAddress(lazerId),
        magicProgram: MAGIC_PROGRAM_ID,
      })
      .rpc();
  }

  /** Rollup: advance one tick by hand (the crank normally does this). */
  async tick(race: PublicKey, lazerId: number) {
    return this.programEr.methods
      .tick()
      .accountsPartial({ race, feed: feedAddress(lazerId) })
      .rpc({ skipPreflight: true });
  }

  /** Rollup: commit the finished race back to Solana. */
  async finishRace(race: PublicKey) {
    return this.programEr.methods
      .finishRace()
      .accountsPartial({
        payer: this.me,
        race,
        magicProgram: MAGIC_PROGRAM_ID,
        magicContext: MAGIC_CONTEXT_ID,
      })
      .rpc();
  }

  /** Wait until the committed race is back under this program on Solana. */
  async waitForUndelegation(race: PublicKey, timeoutMs = 60_000) {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const info = await this.base.getAccountInfo(race);
      if (info && info.owner.equals(PROGRAM_ID)) {
        const decoded = this.decodeRace(info.data);
        if (decoded.status >= RaceStatus.Finished) return decoded;
      }
      if (Date.now() > deadline) throw new Error("Result was not committed in time");
      await sleep(800);
    }
  }

  private lineUp(race: RaceAccount): AccountMeta[] {
    const metas: AccountMeta[] = [];
    for (let i = 0; i < race.racerCount; i++) {
      metas.push({ pubkey: race.racers[i].creature, isSigner: false, isWritable: true });
      metas.push({ pubkey: race.racers[i].owner, isSigner: false, isWritable: true });
    }
    return metas;
  }

  /** Base layer: pay the pot and write each creature's record. */
  async settleRace(address: PublicKey, race: RaceAccount) {
    return this.program.methods
      .settleRace()
      .accountsPartial({
        payer: this.me,
        race: address,
        vault: vaultPda(address),
        treasury: treasuryPda(),
      })
      .remainingAccounts(this.lineUp(race))
      .rpc();
  }

  async claimBet(race: PublicKey, bettor: PublicKey) {
    return this.program.methods
      .claimBet()
      .accountsPartial({
        payer: this.me,
        bettor,
        race,
        vault: vaultPda(race),
        bet: betPda(race, bettor),
      })
      .rpc();
  }

  async cancelRace(address: PublicKey, race: RaceAccount) {
    const owners: AccountMeta[] = [];
    for (let i = 0; i < race.racerCount; i++) {
      owners.push({ pubkey: race.racers[i].owner, isSigner: false, isWritable: true });
    }
    return this.program.methods
      .cancelRace()
      .accountsPartial({ creator: this.me, race: address, vault: vaultPda(address) })
      .remainingAccounts(owners)
      .rpc();
  }

  async closeRace(address: PublicKey) {
    return this.program.methods
      .closeRace()
      .accountsPartial({ creator: this.me, race: address, vault: vaultPda(address) })
      .rpc();
  }
}

/** Rollup slot rate, used to turn a tick interval into a minimum slot gap. */
export async function measureSlotMs(er: Connection, sampleMs = 1200): Promise<number> {
  const s0 = await er.getSlot("processed");
  const t0 = Date.now();
  await sleep(sampleMs);
  const s1 = await er.getSlot("processed");
  const dt = Date.now() - t0;
  return s1 > s0 ? dt / (s1 - s0) : 10;
}

/** Ticks may not come faster than 60% of the nominal interval. */
export function minTickSlots(tickMs: number, slotMs: number): number {
  return Math.max(1, Math.min(2000, Math.round((tickMs * 0.6) / slotMs)));
}
