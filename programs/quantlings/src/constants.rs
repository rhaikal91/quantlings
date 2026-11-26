use anchor_lang::prelude::*;

pub const CREATURE_SEED: &[u8] = b"creature";
pub const RACE_SEED: &[u8] = b"race";
pub const VAULT_SEED: &[u8] = b"vault";
pub const TREASURY_SEED: &[u8] = b"treasury";
pub const BET_SEED: &[u8] = b"bet";

/// 37 neural-net weights followed by 11 cosmetic genes.
pub const GENOME_LEN: usize = 48;
pub const MAX_RACERS: usize = 6;
pub const MAX_TICKS: usize = 240;
pub const MIN_TICKS: u16 = 20;

pub const HATCH_FEE: u64 = 2_000_000;
pub const BREED_FEE: u64 = 4_000_000;
pub const MAX_BREEDS: u8 = 6;
pub const MIN_BET: u64 = 1_000_000;
/// Share of the entry-fee pot and of the betting pool kept by the treasury.
pub const RAKE_BPS: u64 = 500;
pub const MARKET_FEE_BPS: u64 = 250;
pub const BPS: u64 = 10_000;
/// Share of the net pot paid to first place when four or more creatures race.
pub const FIRST_PLACE_BPS: u64 = 7_500;

/// A pending randomness request can be re-issued after this long.
pub const RETRY_AFTER_SECS: i64 = 20;

/// MagicBlock pricing oracle (republishes Pyth Lazer feeds inside the rollup).
pub const ORACLE_PROGRAM_ID: Pubkey = pubkey!("PriCems5tHihc6UDXDjzjeawomAwBduWMGAi8ZUjppd");
pub const ORACLE_FEED_SEED: &[u8] = b"price_feed";
pub const ORACLE_PROVIDER: &[u8] = b"pyth-lazer";
/// A price older than this is treated as "no move" for that tick.
pub const MAX_PRICE_AGE_SECS: i64 = 15;
/// A race cannot start on a price older than this.
pub const MAX_START_PRICE_AGE_SECS: i64 = 60;

/// Rollup validators a race may be delegated to. The validator executes the
/// race and commits its result, so the choice cannot be left to whoever
/// happens to send the delegation. These are MagicBlock's devnet validators
/// for the Asia and Europe regions.
pub const ALLOWED_VALIDATORS: [Pubkey; 2] = [
    pubkey!("MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57"),
    pubkey!("MEUGGrYPxKk17hCr7wpT6s8dtNokZj5U2L57vjYMS8e"),
];

pub const RACE_OPEN: u8 = 0;
pub const RACE_LIVE: u8 = 1;
pub const RACE_FINISHED: u8 = 2;
pub const RACE_SETTLED: u8 = 3;
pub const RACE_CANCELLED: u8 = 4;

pub const CREATURE_INCUBATING: u8 = 0;
pub const CREATURE_READY: u8 = 1;

pub const KIND_HATCHED: u8 = 0;
pub const KIND_BRED: u8 = 1;
