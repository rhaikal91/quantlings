//! Quantlings: creatures whose DNA is a trading strategy, racing each other
//! on a live price feed inside a MagicBlock Ephemeral Rollup.
//!
//! Layering:
//!   base layer : hatch / breed (VRF), market, create / join / bet,
//!                delegate, settle, close
//!   rollup     : start (arms the race, schedules the crank), tick, finish
//!                (commit + undelegate)
//! Money never enters the rollup: entry fees and bets sit in a base-layer
//! vault and are paid out from the committed result.

pub mod constants;
pub mod error;
pub mod genome;
pub mod oracle;
pub mod race;
pub mod sim;
pub mod state;

use anchor_lang::prelude::*;
use anchor_lang::solana_program::instruction::{AccountMeta, Instruction};
use anchor_lang::system_program::{transfer, Transfer};
use anchor_lang::Discriminator;
use ephemeral_rollups_sdk::anchor::{commit, delegate, ephemeral, vrf, vrf_callback};
use ephemeral_rollups_sdk::consts::MAGIC_PROGRAM_ID;
use ephemeral_rollups_sdk::cpi::DelegateConfig;
#[allow(deprecated)]
use ephemeral_rollups_sdk::crank::{ScheduleCrankCpi, ScheduleTaskArgs};
use ephemeral_rollups_sdk::ephem::MagicIntentBundleBuilder;
use ephemeral_rollups_sdk::vrf::consts::{
    program_identity_pubkey, scoped_vrf_identity_const, DEFAULT_QUEUE, DEFAULT_TEST_QUEUE,
};
use ephemeral_rollups_sdk::vrf::instructions::{
    create_request_randomness_ix_const, RequestRandomnessParams,
};
use ephemeral_rollups_sdk::vrf::types::SerializableAccountMeta;

pub use constants::*;
pub use error::QError;
pub use state::*;

declare_id!("Lpv4K8Yb6EqKd5dFqF6dwnbNvGSqiceqPLLe3NYDc45");

/// Requester identity for scoped VRF requests, derived at compile time.
const PROGRAM_IDENTITY: Pubkey = program_identity_pubkey(&crate::ID);

/// Signer the VRF program uses when it calls back into this program. Held in
/// a `const` so the address is derived at compile time: evaluating the
/// derivation inside an account constraint runs it on-chain and exhausts the
/// compute budget.
const VRF_CALLBACK_IDENTITY: Pubkey =
    Pubkey::new_from_array(scoped_vrf_identity_const(&crate::ID).0);

fn pay<'info>(
    from: &Signer<'info>,
    to: AccountInfo<'info>,
    system_program: &Program<'info, System>,
    lamports: u64,
) -> Result<()> {
    if lamports == 0 {
        return Ok(());
    }
    transfer(
        CpiContext::new(
            system_program.key(),
            Transfer { from: from.to_account_info(), to },
        ),
        lamports,
    )
}

/// Move lamports out of a program-owned account.
fn move_lamports(from: &AccountInfo, to: &AccountInfo, lamports: u64) -> Result<()> {
    if lamports == 0 {
        return Ok(());
    }
    let from_balance = from.lamports().checked_sub(lamports).ok_or(QError::Overflow)?;
    let to_balance = to.lamports().checked_add(lamports).ok_or(QError::Overflow)?;
    **from.try_borrow_mut_lamports()? = from_balance;
    **to.try_borrow_mut_lamports()? = to_balance;
    Ok(())
}

fn randomness_ix(
    payer: Pubkey,
    oracle_queue: Pubkey,
    callback_discriminator: &[u8],
    caller_seed: [u8; 32],
    accounts: Vec<SerializableAccountMeta>,
) -> Instruction {
    create_request_randomness_ix_const(
        RequestRandomnessParams {
            payer,
            oracle_queue,
            callback_program_id: crate::ID,
            callback_discriminator: callback_discriminator.to_vec(),
            caller_seed,
            accounts_metas: Some(accounts),
            ..Default::default()
        },
        PROGRAM_IDENTITY,
    )
}

fn caller_seed(id: u64, client_seed: u8, now: i64) -> [u8; 32] {
    let mut seed = [client_seed; 32];
    seed[..8].copy_from_slice(&id.to_le_bytes());
    seed[8..16].copy_from_slice(&now.to_le_bytes());
    seed
}

fn meta(pubkey: Pubkey, is_writable: bool) -> SerializableAccountMeta {
    SerializableAccountMeta { pubkey, is_signer: false, is_writable }
}

/// Read the few race fields the delegate instruction needs without holding a
/// typed account (a delegated account must be passed as an unchecked account).
fn race_header(ai: &AccountInfo) -> Result<(u64, Pubkey, u8, u8, u8)> {
    require_keys_eq!(*ai.owner, crate::ID, QError::BadRaceAccount);
    let data = ai.try_borrow_data()?;
    require!(data.len() == Race::SPACE, QError::BadRaceAccount);
    require!(data[..8] == *Race::DISCRIMINATOR, QError::BadRaceAccount);
    let race: &Race = anchor_lang::__private::bytemuck::from_bytes(&data[8..]);
    Ok((race.id, race.creator, race.status, race.racer_count, race.max_racers))
}

#[ephemeral]
#[program]
pub mod quantlings {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>) -> Result<()> {
        let treasury = &mut ctx.accounts.treasury;
        treasury.admin = ctx.accounts.admin.key();
        treasury.collected = 0;
        treasury.bump = ctx.bumps.treasury;
        Ok(())
    }

    pub fn withdraw_treasury(ctx: Context<WithdrawTreasury>, lamports: u64) -> Result<()> {
        let treasury_ai = ctx.accounts.treasury.to_account_info();
        let keep = Rent::get()?.minimum_balance(treasury_ai.data_len());
        require!(
            treasury_ai.lamports().saturating_sub(keep) >= lamports,
            QError::Overflow
        );
        move_lamports(&treasury_ai, &ctx.accounts.admin.to_account_info(), lamports)
    }

    // ---------------------------------------------------------------- creatures

    /// Create an incubating creature and ask the VRF oracle for its genome.
    pub fn hatch(ctx: Context<Hatch>, id: u64, client_seed: u8) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let creature = &mut ctx.accounts.creature;
        creature.owner = ctx.accounts.payer.key();
        creature.id = id;
        creature.genome = [0; GENOME_LEN];
        creature.generation = 0;
        creature.parent_a = 0;
        creature.parent_b = 0;
        creature.status = CREATURE_INCUBATING;
        creature.kind = KIND_HATCHED;
        creature.breed_count = 0;
        creature.requested_at = now;
        creature.bump = ctx.bumps.creature;
        let creature_key = creature.key();

        pay(
            &ctx.accounts.payer,
            ctx.accounts.treasury.to_account_info(),
            &ctx.accounts.system_program,
            HATCH_FEE,
        )?;
        ctx.accounts.treasury.collected = ctx.accounts.treasury.collected.saturating_add(HATCH_FEE);

        let ix = randomness_ix(
            ctx.accounts.payer.key(),
            ctx.accounts.oracle_queue.key(),
            instruction::HatchCallback::DISCRIMINATOR,
            caller_seed(id, client_seed, now),
            vec![meta(creature_key, true)],
        );
        ctx.accounts
            .invoke_signed_vrf(&ctx.accounts.payer.to_account_info(), &ix)?;
        Ok(())
    }

    /// VRF callback: the randomness becomes the genome.
    pub fn hatch_callback(ctx: Context<HatchCallback>, randomness: [u8; 32]) -> Result<()> {
        let creature = &mut ctx.accounts.creature;
        require!(creature.status == CREATURE_INCUBATING, QError::NotIncubating);
        require!(creature.kind == KIND_HATCHED, QError::NotIncubating);
        creature.genome = genome::hatch_genome(&randomness);
        creature.status = CREATURE_READY;
        creature.born_at = Clock::get()?.unix_timestamp;
        Ok(())
    }

    /// Re-issue a hatch request whose callback never arrived.
    pub fn retry_hatch(ctx: Context<RetryHatch>, client_seed: u8) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let creature = &mut ctx.accounts.creature;
        require!(creature.status == CREATURE_INCUBATING, QError::NotIncubating);
        require!(creature.kind == KIND_HATCHED, QError::NotIncubating);
        require!(now - creature.requested_at >= RETRY_AFTER_SECS, QError::RetryTooSoon);
        creature.requested_at = now;
        let ix = randomness_ix(
            ctx.accounts.payer.key(),
            ctx.accounts.oracle_queue.key(),
            instruction::HatchCallback::DISCRIMINATOR,
            caller_seed(creature.id, client_seed, now),
            vec![meta(creature.key(), true)],
        );
        ctx.accounts
            .invoke_signed_vrf(&ctx.accounts.payer.to_account_info(), &ix)?;
        Ok(())
    }

    /// Breed two of your creatures. The child's genome is decided by VRF.
    pub fn breed(ctx: Context<Breed>, child_id: u64, client_seed: u8) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        require_keys_neq!(
            ctx.accounts.parent_a.key(),
            ctx.accounts.parent_b.key(),
            QError::SameParent
        );
        let (a, b) = (&ctx.accounts.parent_a, &ctx.accounts.parent_b);
        require!(
            a.status == CREATURE_READY && b.status == CREATURE_READY,
            QError::NotReady
        );
        require!(
            a.breed_count < MAX_BREEDS && b.breed_count < MAX_BREEDS,
            QError::BreedLimit
        );
        let fee = BREED_FEE * (1 + a.breed_count.max(b.breed_count) as u64);
        let generation = a.generation.max(b.generation).saturating_add(1);
        let (a_id, b_id) = (a.id, b.id);
        let (a_key, b_key) = (a.key(), b.key());

        ctx.accounts.parent_a.breed_count += 1;
        ctx.accounts.parent_b.breed_count += 1;

        let child = &mut ctx.accounts.child;
        child.owner = ctx.accounts.payer.key();
        child.id = child_id;
        child.genome = [0; GENOME_LEN];
        child.generation = generation;
        child.parent_a = a_id;
        child.parent_b = b_id;
        child.status = CREATURE_INCUBATING;
        child.kind = KIND_BRED;
        child.breed_count = 0;
        child.requested_at = now;
        child.bump = ctx.bumps.child;
        let child_key = child.key();

        pay(
            &ctx.accounts.payer,
            ctx.accounts.treasury.to_account_info(),
            &ctx.accounts.system_program,
            fee,
        )?;
        ctx.accounts.treasury.collected = ctx.accounts.treasury.collected.saturating_add(fee);

        let ix = randomness_ix(
            ctx.accounts.payer.key(),
            ctx.accounts.oracle_queue.key(),
            instruction::BreedCallback::DISCRIMINATOR,
            caller_seed(child_id, client_seed, now),
            vec![meta(child_key, true), meta(a_key, false), meta(b_key, false)],
        );
        ctx.accounts
            .invoke_signed_vrf(&ctx.accounts.payer.to_account_info(), &ix)?;
        Ok(())
    }

    /// VRF callback: crossover of the two parents plus mutation.
    pub fn breed_callback(ctx: Context<BreedCallback>, randomness: [u8; 32]) -> Result<()> {
        let (a, b) = (&ctx.accounts.parent_a, &ctx.accounts.parent_b);
        let child = &mut ctx.accounts.child;
        require!(child.status == CREATURE_INCUBATING, QError::NotIncubating);
        require!(child.kind == KIND_BRED, QError::NotIncubating);
        require!(child.parent_a == a.id && child.parent_b == b.id, QError::WrongParent);
        child.genome = genome::breed_genome(&a.genome, &b.genome, &randomness);
        child.status = CREATURE_READY;
        child.born_at = Clock::get()?.unix_timestamp;
        Ok(())
    }

    /// Re-issue a breed request whose callback never arrived.
    pub fn retry_breed(ctx: Context<RetryBreed>, client_seed: u8) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let (a, b) = (&ctx.accounts.parent_a, &ctx.accounts.parent_b);
        let child = &mut ctx.accounts.child;
        require!(child.status == CREATURE_INCUBATING, QError::NotIncubating);
        require!(child.kind == KIND_BRED, QError::NotIncubating);
        require!(child.parent_a == a.id && child.parent_b == b.id, QError::WrongParent);
        require!(now - child.requested_at >= RETRY_AFTER_SECS, QError::RetryTooSoon);
        child.requested_at = now;
        let ix = randomness_ix(
            ctx.accounts.payer.key(),
            ctx.accounts.oracle_queue.key(),
            instruction::BreedCallback::DISCRIMINATOR,
            caller_seed(child.id, client_seed, now),
            vec![meta(child.key(), true), meta(a.key(), false), meta(b.key(), false)],
        );
        ctx.accounts
            .invoke_signed_vrf(&ctx.accounts.payer.to_account_info(), &ix)?;
        Ok(())
    }

    /// List a creature for sale. A price of zero removes the listing.
    pub fn list_creature(ctx: Context<OwnerOnly>, price: u64) -> Result<()> {
        let creature = &mut ctx.accounts.creature;
        require!(creature.status == CREATURE_READY, QError::NotReady);
        creature.price = price;
        Ok(())
    }

    pub fn buy_creature(ctx: Context<BuyCreature>, expected_price: u64) -> Result<()> {
        let price = ctx.accounts.creature.price;
        require!(price > 0, QError::NotListed);
        require!(price == expected_price, QError::PriceMismatch);
        let fee = price * MARKET_FEE_BPS / BPS;
        pay(
            &ctx.accounts.buyer,
            ctx.accounts.seller.to_account_info(),
            &ctx.accounts.system_program,
            price - fee,
        )?;
        pay(
            &ctx.accounts.buyer,
            ctx.accounts.treasury.to_account_info(),
            &ctx.accounts.system_program,
            fee,
        )?;
        ctx.accounts.treasury.collected = ctx.accounts.treasury.collected.saturating_add(fee);
        let creature = &mut ctx.accounts.creature;
        creature.owner = ctx.accounts.buyer.key();
        creature.price = 0;
        Ok(())
    }

    pub fn transfer_creature(ctx: Context<OwnerOnly>, new_owner: Pubkey) -> Result<()> {
        let creature = &mut ctx.accounts.creature;
        creature.owner = new_owner;
        creature.price = 0;
        Ok(())
    }

    // -------------------------------------------------------------------- races

    #[allow(clippy::too_many_arguments)]
    pub fn create_race(
        ctx: Context<CreateRace>,
        id: u64,
        lazer_id: u32,
        total_ticks: u16,
        tick_ms: u16,
        min_tick_slots: u16,
        leverage: u16,
        fee_nano: u32,
        entry_fee: u64,
        max_racers: u8,
    ) -> Result<()> {
        require!(
            (MIN_TICKS..=MAX_TICKS as u16).contains(&total_ticks)
                && (100..=2000).contains(&tick_ms)
                && (1..=2000).contains(&min_tick_slots)
                && (1..=5000).contains(&leverage)
                && fee_nano <= 100_000
                && entry_fee <= 10_000_000_000
                && (1..=MAX_RACERS as u8).contains(&max_racers),
            QError::BadRaceParams
        );
        let mut race = ctx.accounts.race.load_init()?;
        race.id = id;
        race.creator = ctx.accounts.creator.key();
        race.lazer_id = lazer_id;
        race.feed = oracle::feed_address(lazer_id);
        race.total_ticks = total_ticks;
        race.tick_ms = tick_ms;
        race.min_tick_slots = min_tick_slots;
        race.leverage = leverage;
        race.fee_nano = fee_nano;
        race.entry_fee = entry_fee;
        race.max_racers = max_racers;
        race.status = RACE_OPEN;
        race.created_at = Clock::get()?.unix_timestamp;
        race.bump = ctx.bumps.race;
        race.vault_bump = ctx.bumps.vault;

        let vault = &mut ctx.accounts.vault;
        vault.race = ctx.accounts.race.key();
        vault.bump = ctx.bumps.vault;
        Ok(())
    }

    /// Enter a creature. Its genome is copied into the race, and the entry
    /// fee goes to the base-layer vault.
    pub fn join_race(ctx: Context<JoinRace>) -> Result<()> {
        let mut race = ctx.accounts.race.load_mut()?;
        require!(race.status == RACE_OPEN, QError::RaceNotOpen);
        let n = race.racer_count as usize;
        require!(n < race.max_racers as usize, QError::RaceFull);
        let creature_key = ctx.accounts.creature.key();
        for i in 0..n {
            require_keys_neq!(race.racers[i].creature, creature_key, QError::AlreadyEntered);
        }
        let entry_fee = race.entry_fee;
        pay(
            &ctx.accounts.payer,
            ctx.accounts.vault.to_account_info(),
            &ctx.accounts.system_program,
            entry_fee,
        )?;
        let racer = &mut race.racers[n];
        racer.creature = creature_key;
        racer.owner = ctx.accounts.payer.key();
        racer.genome = ctx.accounts.creature.genome;
        racer.equity = sim::EQ_START;
        race.racer_count = (n + 1) as u8;
        race.pot = race.pot.checked_add(entry_fee).ok_or(QError::Overflow)?;
        Ok(())
    }

    /// Back a creature before the race starts. Winner-takes-pool.
    pub fn place_bet(ctx: Context<PlaceBet>, pick: u8, lamports: u64) -> Result<()> {
        let mut race = ctx.accounts.race.load_mut()?;
        require!(race.status == RACE_OPEN, QError::RaceNotOpen);
        require!(pick < race.racer_count && lamports >= MIN_BET, QError::BadBet);
        let bet = &mut ctx.accounts.bet;
        if bet.amount == 0 {
            bet.race = ctx.accounts.race.key();
            bet.bettor = ctx.accounts.bettor.key();
            bet.pick = pick;
            bet.bump = ctx.bumps.bet;
            race.bets_open += 1;
        } else {
            require!(bet.pick == pick, QError::BadBet);
        }
        bet.amount = bet.amount.checked_add(lamports).ok_or(QError::Overflow)?;
        pay(
            &ctx.accounts.bettor,
            ctx.accounts.vault.to_account_info(),
            &ctx.accounts.system_program,
            lamports,
        )?;
        race.bet_pools[pick as usize] = race.bet_pools[pick as usize]
            .checked_add(lamports)
            .ok_or(QError::Overflow)?;
        race.bet_total = race.bet_total.checked_add(lamports).ok_or(QError::Overflow)?;
        Ok(())
    }

    /// Hand the race state to the rollup. Joining and betting stop here.
    pub fn delegate_race(ctx: Context<DelegateRace>) -> Result<()> {
        let (id, creator, status, racer_count, max_racers) =
            race_header(&ctx.accounts.race.to_account_info())?;
        require!(status == RACE_OPEN, QError::RaceNotOpen);
        require!(racer_count >= 1, QError::RaceEmpty);
        require!(
            ctx.accounts.payer.key() == creator || racer_count == max_racers,
            QError::NotCreator
        );
        let validator = ctx
            .accounts
            .validator
            .as_ref()
            .map(|v| v.key())
            .ok_or(QError::BadValidator)?;
        require!(ALLOWED_VALIDATORS.contains(&validator), QError::BadValidator);
        ctx.accounts.delegate_race(
            &ctx.accounts.payer,
            &[RACE_SEED, &id.to_le_bytes()],
            DelegateConfig {
                validator: Some(validator),
                ..Default::default()
            },
        )?;
        Ok(())
    }

    /// Runs in the rollup. Arms the race at the current oracle price and
    /// schedules a crank that calls `tick` on an interval.
    pub fn start_race<'info>(
        ctx: Context<'info, StartRace<'info>>,
        use_crank: bool,
    ) -> Result<()> {
        let clock = Clock::get()?;
        let (id, tick_ms, total_ticks) = {
            let mut race = ctx.accounts.race.load_mut()?;
            require!(race.status == RACE_OPEN, QError::RaceNotOpen);
            require!(race.racer_count >= 1, QError::RaceEmpty);
            require_keys_eq!(ctx.accounts.feed.key(), race.feed, QError::WrongFeed);
            let px = oracle::read_price(&ctx.accounts.feed.to_account_info())?;
            require!(
                clock.unix_timestamp.saturating_sub(px.publish_time) <= MAX_START_PRICE_AGE_SECS,
                QError::StaleFeed
            );
            race::begin(&mut race, px.price, px.publish_time, clock.slot, clock.unix_timestamp);
            (race.id, race.tick_ms, race.total_ticks)
        };

        if use_crank {
            let tick_ix = Instruction {
                program_id: crate::ID,
                accounts: vec![
                    AccountMeta::new(ctx.accounts.race.key(), false),
                    AccountMeta::new_readonly(ctx.accounts.feed.key(), false),
                ],
                data: anchor_lang::InstructionData::data(&crate::instruction::Tick {}),
            };
            #[allow(deprecated)]
            ScheduleCrankCpi {
                payer: &ctx.accounts.payer,
                magic_program: &ctx.accounts.magic_program,
                instruction_accounts: &[
                    ctx.accounts.race.to_account_info(),
                    ctx.accounts.feed.to_account_info(),
                ],
                args: ScheduleTaskArgs {
                    task_id: (id & (i64::MAX as u64)) as i64,
                    execution_interval_millis: tick_ms as i64,
                    // spare iterations cover ticks skipped by the rate limit
                    iterations: total_ticks as i64 + 40,
                    instructions: vec![tick_ix],
                },
            }
            .invoke()?;
        }
        Ok(())
    }

    /// Runs in the rollup, called by the crank (or by anyone). Permissionless
    /// and deterministic: it reads the oracle price and advances every
    /// creature by one step. Calls that arrive too early, or after the race
    /// has finished, do nothing.
    pub fn tick(ctx: Context<Tick>) -> Result<()> {
        let clock = Clock::get()?;
        let mut race = ctx.accounts.race.load_mut()?;
        if race.status != RACE_LIVE {
            return Ok(());
        }
        require_keys_eq!(ctx.accounts.feed.key(), race.feed, QError::WrongFeed);
        if clock.slot < race.last_tick_slot.saturating_add(race.min_tick_slots as u64) {
            return Ok(());
        }
        let px = oracle::read_price(&ctx.accounts.feed.to_account_info())?;
        let stale = clock.unix_timestamp.saturating_sub(px.publish_time) > MAX_PRICE_AGE_SECS;
        let price = if stale { race.last_price } else { px.price };
        race::run_tick(&mut race, price, px.publish_time, clock.slot, clock.unix_timestamp);
        Ok(())
    }

    /// Runs in the rollup once the race is over: commit the result to Solana
    /// and return the account to this program.
    pub fn finish_race(ctx: Context<FinishRace>) -> Result<()> {
        {
            let race = ctx.accounts.race.load()?;
            require!(race.status == RACE_FINISHED, QError::RaceNotFinished);
        }
        MagicIntentBundleBuilder::new(
            ctx.accounts.payer.to_account_info(),
            ctx.accounts.magic_context.to_account_info(),
            ctx.accounts.magic_program.to_account_info(),
        )
        .commit_and_undelegate(&[ctx.accounts.race.to_account_info()])
        .build_and_invoke()?;
        Ok(())
    }

    /// Base layer, after the result is committed. Pays the pot and writes each
    /// creature's record. Remaining accounts: (creature, owner) per racer, in
    /// line-up order.
    pub fn settle_race<'info>(ctx: Context<'info, SettleRace<'info>>) -> Result<()> {
        let vault_ai = ctx.accounts.vault.to_account_info();
        let treasury_ai = ctx.accounts.treasury.to_account_info();
        let mut race = ctx.accounts.race.load_mut()?;
        require!(race.status == RACE_FINISHED, QError::RaceNotFinished);
        let n = race.racer_count as usize;
        require!(
            ctx.remaining_accounts.len() == n * 2,
            QError::BadRemainingAccounts
        );

        let pot = race.pot;
        let rake = if n >= 2 { pot * RAKE_BPS / BPS } else { 0 };
        let net = pot - rake;
        let first = if n >= 4 { net * FIRST_PLACE_BPS / BPS } else { net };
        let second = net - first;
        let podium_cutoff = (n as u8 / 2).max(1);

        for i in 0..n {
            let racer = race.racers[i];
            let creature_ai = &ctx.remaining_accounts[i * 2];
            let owner_ai = &ctx.remaining_accounts[i * 2 + 1];
            require_keys_eq!(creature_ai.key(), racer.creature, QError::BadRemainingAccounts);
            require_keys_eq!(owner_ai.key(), racer.owner, QError::BadRemainingAccounts);

            let prize = match racer.rank {
                1 => first,
                2 => second,
                _ => 0,
            };
            move_lamports(&vault_ai, owner_ai, prize)?;

            // a solo run is practice and leaves the record untouched
            if n >= 2 {
                let mut creature: Account<Creature> = Account::try_from(creature_ai)?;
                let pnl_bps = (racer.equity - sim::EQ_START) / 100;
                creature.races = creature.races.saturating_add(1);
                if racer.rank == 1 {
                    creature.wins = creature.wins.saturating_add(1);
                }
                if racer.rank <= podium_cutoff {
                    creature.podiums = creature.podiums.saturating_add(1);
                }
                if racer.ko_tick != 0 {
                    creature.kos = creature.kos.saturating_add(1);
                }
                creature.total_pnl_bps = creature.total_pnl_bps.saturating_add(pnl_bps);
                let pnl_i32 = pnl_bps.clamp(i32::MIN as i64, i32::MAX as i64) as i32;
                if creature.races == 1 || pnl_i32 > creature.best_pnl_bps {
                    creature.best_pnl_bps = pnl_i32;
                }
                creature.earnings = creature.earnings.saturating_add(prize);
                creature.exit(&crate::ID)?;
            }
        }

        // betting pool: winners split it pro rata; with no winning bets,
        // everyone is refunded and no rake is taken
        let winner_pool = race.bet_pools[race.winner as usize];
        let bet_rake = if winner_pool > 0 { race.bet_total * RAKE_BPS / BPS } else { 0 };
        race.bet_total -= bet_rake;

        move_lamports(&vault_ai, &treasury_ai, rake + bet_rake)?;
        ctx.accounts.treasury.collected =
            ctx.accounts.treasury.collected.saturating_add(rake + bet_rake);
        race.status = RACE_SETTLED;
        Ok(())
    }

    /// Collect a bet after settlement (or a refund if the race was cancelled
    /// or nobody backed the winner). Anyone may trigger it; funds only ever go
    /// to the bettor.
    pub fn claim_bet(ctx: Context<ClaimBet>) -> Result<()> {
        let mut race = ctx.accounts.race.load_mut()?;
        require!(
            race.status == RACE_SETTLED || race.status == RACE_CANCELLED,
            QError::RaceNotSettled
        );
        let bet = &ctx.accounts.bet;
        let winner_pool = race.bet_pools[race.winner as usize];
        let payout = if race.status == RACE_CANCELLED || winner_pool == 0 {
            bet.amount
        } else if bet.pick == race.winner {
            (bet.amount as u128 * race.bet_total as u128 / winner_pool as u128) as u64
        } else {
            0
        };
        move_lamports(
            &ctx.accounts.vault.to_account_info(),
            &ctx.accounts.bettor.to_account_info(),
            payout,
        )?;
        race.bets_open = race.bets_open.saturating_sub(1);
        Ok(())
    }

    /// Creator cancels a race that has not started. Remaining accounts: one
    /// owner wallet per racer, in line-up order.
    pub fn cancel_race<'info>(ctx: Context<'info, CancelRace<'info>>) -> Result<()> {
        let vault_ai = ctx.accounts.vault.to_account_info();
        let mut race = ctx.accounts.race.load_mut()?;
        require!(race.status == RACE_OPEN, QError::RaceNotOpen);
        let n = race.racer_count as usize;
        require!(ctx.remaining_accounts.len() == n, QError::BadRemainingAccounts);
        let entry_fee = race.entry_fee;
        for i in 0..n {
            let owner_ai = &ctx.remaining_accounts[i];
            require_keys_eq!(owner_ai.key(), race.racers[i].owner, QError::BadRemainingAccounts);
            move_lamports(&vault_ai, owner_ai, entry_fee)?;
        }
        race.pot = 0;
        race.status = RACE_CANCELLED;
        Ok(())
    }

    /// Reclaim the rent of a finished race once every bet has been claimed.
    pub fn close_race(ctx: Context<CloseRace>) -> Result<()> {
        let race = ctx.accounts.race.load()?;
        require!(
            race.status == RACE_SETTLED || race.status == RACE_CANCELLED,
            QError::RaceNotSettled
        );
        require!(race.bets_open == 0, QError::BetsOutstanding);
        Ok(())
    }
}

// ------------------------------------------------------------------- contexts

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(
        init,
        payer = admin,
        space = 8 + Treasury::INIT_SPACE,
        seeds = [TREASURY_SEED],
        bump
    )]
    pub treasury: Account<'info, Treasury>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct WithdrawTreasury<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(mut, seeds = [TREASURY_SEED], bump = treasury.bump, has_one = admin)]
    pub treasury: Account<'info, Treasury>,
}

#[vrf]
#[derive(Accounts)]
#[instruction(id: u64)]
pub struct Hatch<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(
        init,
        payer = payer,
        space = 8 + Creature::INIT_SPACE,
        seeds = [CREATURE_SEED, &id.to_le_bytes()],
        bump
    )]
    pub creature: Account<'info, Creature>,
    #[account(mut, seeds = [TREASURY_SEED], bump = treasury.bump)]
    pub treasury: Account<'info, Treasury>,
    /// CHECK: VRF oracle queue, restricted to the known base-layer queues.
    #[account(
        mut,
        constraint = oracle_queue.key() == DEFAULT_QUEUE || oracle_queue.key() == DEFAULT_TEST_QUEUE
    )]
    pub oracle_queue: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[vrf_callback]
#[derive(Accounts)]
pub struct HatchCallback<'info> {
    #[account(address = VRF_CALLBACK_IDENTITY)]
    pub vrf_program_identity: Signer<'info>,
    #[account(mut)]
    pub creature: Account<'info, Creature>,
}

#[vrf]
#[derive(Accounts)]
pub struct RetryHatch<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut, constraint = creature.owner == payer.key() @ QError::NotOwner)]
    pub creature: Account<'info, Creature>,
    /// CHECK: VRF oracle queue, restricted to the known base-layer queues.
    #[account(
        mut,
        constraint = oracle_queue.key() == DEFAULT_QUEUE || oracle_queue.key() == DEFAULT_TEST_QUEUE
    )]
    pub oracle_queue: UncheckedAccount<'info>,
}

#[vrf]
#[derive(Accounts)]
#[instruction(child_id: u64)]
pub struct Breed<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut, constraint = parent_a.owner == payer.key() @ QError::NotOwner)]
    pub parent_a: Account<'info, Creature>,
    #[account(mut, constraint = parent_b.owner == payer.key() @ QError::NotOwner)]
    pub parent_b: Account<'info, Creature>,
    #[account(
        init,
        payer = payer,
        space = 8 + Creature::INIT_SPACE,
        seeds = [CREATURE_SEED, &child_id.to_le_bytes()],
        bump
    )]
    pub child: Account<'info, Creature>,
    #[account(mut, seeds = [TREASURY_SEED], bump = treasury.bump)]
    pub treasury: Account<'info, Treasury>,
    /// CHECK: VRF oracle queue, restricted to the known base-layer queues.
    #[account(
        mut,
        constraint = oracle_queue.key() == DEFAULT_QUEUE || oracle_queue.key() == DEFAULT_TEST_QUEUE
    )]
    pub oracle_queue: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[vrf_callback]
#[derive(Accounts)]
pub struct BreedCallback<'info> {
    #[account(address = VRF_CALLBACK_IDENTITY)]
    pub vrf_program_identity: Signer<'info>,
    #[account(mut)]
    pub child: Account<'info, Creature>,
    pub parent_a: Account<'info, Creature>,
    pub parent_b: Account<'info, Creature>,
}

#[vrf]
#[derive(Accounts)]
pub struct RetryBreed<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut, constraint = child.owner == payer.key() @ QError::NotOwner)]
    pub child: Account<'info, Creature>,
    pub parent_a: Account<'info, Creature>,
    pub parent_b: Account<'info, Creature>,
    /// CHECK: VRF oracle queue, restricted to the known base-layer queues.
    #[account(
        mut,
        constraint = oracle_queue.key() == DEFAULT_QUEUE || oracle_queue.key() == DEFAULT_TEST_QUEUE
    )]
    pub oracle_queue: UncheckedAccount<'info>,
}

#[derive(Accounts)]
pub struct OwnerOnly<'info> {
    pub owner: Signer<'info>,
    #[account(mut, has_one = owner @ QError::NotOwner)]
    pub creature: Account<'info, Creature>,
}

#[derive(Accounts)]
pub struct BuyCreature<'info> {
    #[account(mut)]
    pub buyer: Signer<'info>,
    #[account(mut)]
    pub creature: Account<'info, Creature>,
    /// CHECK: paid the sale price; must be the current owner.
    #[account(mut, address = creature.owner @ QError::NotOwner)]
    pub seller: UncheckedAccount<'info>,
    #[account(mut, seeds = [TREASURY_SEED], bump = treasury.bump)]
    pub treasury: Account<'info, Treasury>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(id: u64)]
pub struct CreateRace<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    #[account(
        init,
        payer = creator,
        space = Race::SPACE,
        seeds = [RACE_SEED, &id.to_le_bytes()],
        bump
    )]
    pub race: AccountLoader<'info, Race>,
    #[account(
        init,
        payer = creator,
        space = 8 + Vault::INIT_SPACE,
        seeds = [VAULT_SEED, race.key().as_ref()],
        bump
    )]
    pub vault: Account<'info, Vault>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct JoinRace<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(
        constraint = creature.owner == payer.key() @ QError::NotOwner,
        constraint = creature.status == CREATURE_READY @ QError::NotReady
    )]
    pub creature: Account<'info, Creature>,
    #[account(mut)]
    pub race: AccountLoader<'info, Race>,
    #[account(mut, seeds = [VAULT_SEED, race.key().as_ref()], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct PlaceBet<'info> {
    #[account(mut)]
    pub bettor: Signer<'info>,
    #[account(mut)]
    pub race: AccountLoader<'info, Race>,
    #[account(mut, seeds = [VAULT_SEED, race.key().as_ref()], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    #[account(
        init_if_needed,
        payer = bettor,
        space = 8 + Bet::INIT_SPACE,
        seeds = [BET_SEED, race.key().as_ref(), bettor.key().as_ref()],
        bump
    )]
    pub bet: Account<'info, Bet>,
    pub system_program: Program<'info, System>,
}

#[delegate]
#[derive(Accounts)]
pub struct DelegateRace<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    /// CHECK: the race PDA; owner, size and discriminator are checked in the handler.
    #[account(mut, del)]
    pub race: UncheckedAccount<'info>,
    /// CHECK: rollup validator to delegate to.
    pub validator: Option<UncheckedAccount<'info>>,
}

#[derive(Accounts)]
pub struct StartRace<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut)]
    pub race: AccountLoader<'info, Race>,
    /// CHECK: checked against `race.feed` and decoded by `oracle::read_price`.
    pub feed: UncheckedAccount<'info>,
    /// CHECK: the Magic program, target of the crank-scheduling CPI.
    #[account(address = MAGIC_PROGRAM_ID)]
    pub magic_program: UncheckedAccount<'info>,
}

#[derive(Accounts)]
pub struct Tick<'info> {
    #[account(mut)]
    pub race: AccountLoader<'info, Race>,
    /// CHECK: checked against `race.feed` and decoded by `oracle::read_price`.
    pub feed: UncheckedAccount<'info>,
}

#[commit]
#[derive(Accounts)]
pub struct FinishRace<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut)]
    pub race: AccountLoader<'info, Race>,
}

#[derive(Accounts)]
pub struct SettleRace<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut)]
    pub race: AccountLoader<'info, Race>,
    #[account(mut, seeds = [VAULT_SEED, race.key().as_ref()], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    #[account(mut, seeds = [TREASURY_SEED], bump = treasury.bump)]
    pub treasury: Account<'info, Treasury>,
}

#[derive(Accounts)]
pub struct ClaimBet<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    /// CHECK: receives the payout and the bet account's rent; must be the bettor.
    #[account(mut, address = bet.bettor)]
    pub bettor: UncheckedAccount<'info>,
    #[account(mut)]
    pub race: AccountLoader<'info, Race>,
    #[account(mut, seeds = [VAULT_SEED, race.key().as_ref()], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    #[account(
        mut,
        close = bettor,
        seeds = [BET_SEED, race.key().as_ref(), bettor.key().as_ref()],
        bump = bet.bump
    )]
    pub bet: Account<'info, Bet>,
}

#[derive(Accounts)]
pub struct CancelRace<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    #[account(mut, constraint = race.load()?.creator == creator.key() @ QError::NotCreator)]
    pub race: AccountLoader<'info, Race>,
    #[account(mut, seeds = [VAULT_SEED, race.key().as_ref()], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
}

#[derive(Accounts)]
pub struct CloseRace<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    #[account(
        mut,
        close = creator,
        constraint = race.load()?.creator == creator.key() @ QError::NotCreator
    )]
    pub race: AccountLoader<'info, Race>,
    #[account(
        mut,
        close = creator,
        seeds = [VAULT_SEED, race.key().as_ref()],
        bump = vault.bump
    )]
    pub vault: Account<'info, Vault>,
}
