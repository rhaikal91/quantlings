use anchor_lang::prelude::*;

use crate::constants::*;

/// A creature: an owned asset whose genome is the weights of a small neural
/// net. The net is its trading strategy; the trailing genes drive its looks.
#[account]
#[derive(InitSpace)]
pub struct Creature {
    pub owner: Pubkey,
    pub id: u64,
    pub genome: [i8; GENOME_LEN],
    pub generation: u16,
    /// Parent creature ids, zero for a hatched creature.
    pub parent_a: u64,
    pub parent_b: u64,
    pub status: u8,
    pub kind: u8,
    pub breed_count: u8,
    pub races: u32,
    pub wins: u32,
    pub podiums: u32,
    pub kos: u32,
    /// Sum of race results in basis points of starting equity.
    pub total_pnl_bps: i64,
    pub best_pnl_bps: i32,
    /// Lamports won from race pots.
    pub earnings: u64,
    pub born_at: i64,
    pub requested_at: i64,
    /// Listing price in lamports, zero when not for sale.
    pub price: u64,
    pub bump: u8,
}

/// Holds entry fees and bets for one race. Stays on the base layer for the
/// whole race; only the race state is delegated to the rollup.
#[account]
#[derive(InitSpace)]
pub struct Vault {
    pub race: Pubkey,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Treasury {
    pub admin: Pubkey,
    pub collected: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Bet {
    pub race: Pubkey,
    pub bettor: Pubkey,
    pub amount: u64,
    pub pick: u8,
    pub bump: u8,
}

/// One entrant. The genome is copied in at join time so the tick loop needs
/// no creature accounts inside the rollup.
#[zero_copy]
pub struct Racer {
    pub creature: Pubkey,
    pub owner: Pubkey,
    /// 1_000_000 = starting equity.
    pub equity: i64,
    pub genome: [i8; GENOME_LEN],
    /// Position in per-mille of the race leverage, -1000 (max short) to 1000.
    pub position: i16,
    /// Tick at which the creature was liquidated, plus one. Zero while alive.
    pub ko_tick: u16,
    /// Number of long/short reversals.
    pub flips: u16,
    /// Final placing, 1-based. Zero until the race finishes.
    pub rank: u8,
    pub _pad: u8,
}

/// Race state. Delegated to the rollup while live, committed back once.
/// Zero-copy so a tick costs only the net evaluations, and laid out with no
/// implicit padding (fields ordered by alignment).
#[account(zero_copy)]
pub struct Race {
    pub id: u64,
    pub entry_fee: u64,
    pub pot: u64,
    /// Total bets while open; net distributable pool once settled.
    pub bet_total: u64,
    pub start_ts: i64,
    pub end_ts: i64,
    pub start_price: i64,
    pub last_price: i64,
    pub last_tick_slot: u64,
    pub last_publish_time: i64,
    /// Market features, shared by every creature (see `sim`).
    pub vol: i64,
    pub vol_slow: i64,
    pub mom_fast: i64,
    pub mom_slow: i64,
    pub created_at: i64,
    pub bet_pools: [u64; MAX_RACERS],
    pub creator: Pubkey,
    pub feed: Pubkey,
    pub racers: [Racer; MAX_RACERS],
    /// Price per tick, relative to the start price in units of 1e-7.
    pub price_hist: [i32; MAX_TICKS],
    pub lazer_id: u32,
    /// Trading cost per unit of notional turned over, in units of 1e-9.
    pub fee_nano: u32,
    /// Number of unclaimed bets.
    pub bets_open: u32,
    pub _pad0: u32,
    /// Equity per tick per racer in basis points of starting equity.
    pub equity_hist: [[u16; MAX_RACERS]; MAX_TICKS],
    pub tick: u16,
    pub total_ticks: u16,
    pub tick_ms: u16,
    pub leverage: u16,
    /// Position per tick per racer in percent, -100 to 100.
    pub pos_hist: [[i8; MAX_RACERS]; MAX_TICKS],
    pub status: u8,
    pub racer_count: u8,
    pub max_racers: u8,
    pub bump: u8,
    pub vault_bump: u8,
    /// Index of the winning racer once finished.
    pub winner: u8,
    /// Minimum number of rollup slots between two ticks. Chosen by the
    /// creator from the rollup's measured slot time, so the pace of a race
    /// does not depend on an assumed slot duration.
    pub min_tick_slots: u16,
}

impl Race {
    pub const SPACE: usize = 8 + core::mem::size_of::<Race>();
}
