//! The race loop. Operates on the zero-copy `Race` in place.

use crate::constants::*;
use crate::sim::{self, Market};
use crate::state::{Race, Racer};

/// Arm a race at its starting price.
pub fn begin(race: &mut Race, price: i64, publish_time: i64, slot: u64, now: i64) {
    let m = Market::new();
    race.start_price = price;
    race.last_price = price;
    race.last_publish_time = publish_time;
    race.start_ts = now;
    race.end_ts = 0;
    race.last_tick_slot = slot;
    race.vol = m.vol;
    race.vol_slow = m.vol_slow;
    race.mom_fast = m.mom_fast;
    race.mom_slow = m.mom_slow;
    race.tick = 0;
    race.winner = 0;
    race.status = RACE_LIVE;
    for i in 0..race.racer_count as usize {
        let r = &mut race.racers[i];
        r.equity = sim::EQ_START;
        r.position = 0;
        r.ko_tick = 0;
        r.flips = 0;
        r.rank = 0;
    }
}

fn knock_out(r: &mut Racer, tick: usize) {
    r.equity = 0;
    r.position = 0;
    r.ko_tick = tick as u16 + 1;
}

/// Advance one tick at `price`: mark every position to market, refresh the
/// shared market features, let each creature's net pick its next position,
/// and record history. Finishes the race on the last tick, or early once at
/// most one creature is still standing.
pub fn run_tick(race: &mut Race, price: i64, publish_time: i64, slot: u64, now: i64) {
    let t = race.tick as usize;
    let total = (race.total_ticks as usize).min(MAX_TICKS);
    if race.status != RACE_LIVE || t >= total {
        return;
    }
    let n = (race.racer_count as usize).min(MAX_RACERS);
    let leverage = race.leverage;
    let fee_nano = race.fee_nano;
    let r = sim::tick_return(race.last_price, price);

    for i in 0..n {
        let rc = &mut race.racers[i];
        if rc.ko_tick != 0 {
            continue;
        }
        rc.equity = sim::apply_return(rc.equity, rc.position as i32, leverage, r);
        if rc.equity <= sim::KO_LEVEL {
            knock_out(rc, t);
        }
    }

    let mut m = Market {
        vol: race.vol,
        vol_slow: race.vol_slow,
        mom_fast: race.mom_fast,
        mom_slow: race.mom_slow,
        z: 0,
    };
    sim::update_market(&mut m, r);
    race.vol = m.vol;
    race.vol_slow = m.vol_slow;
    race.mom_fast = m.mom_fast;
    race.mom_slow = m.mom_slow;

    let mut alive = 0usize;
    for i in 0..n {
        let rc = &mut race.racers[i];
        if rc.ko_tick != 0 {
            continue;
        }
        let pos = rc.position as i32;
        let x = sim::features(&m, pos, rc.equity, t as u16, total as u16);
        let target = sim::forward(&rc.genome, &x);
        let delta = target - pos;
        if delta.abs() >= sim::DEADBAND {
            rc.equity -= sim::trade_cost(rc.equity, delta, leverage, fee_nano);
            if pos != 0 && target != 0 && (pos > 0) != (target > 0) {
                rc.flips = rc.flips.saturating_add(1);
            }
            rc.position = target as i16;
            if rc.equity <= sim::KO_LEVEL {
                knock_out(rc, t);
                continue;
            }
        }
        alive += 1;
    }

    race.price_hist[t] = sim::price_rel(race.start_price, price);
    for i in 0..n {
        race.equity_hist[t][i] = sim::equity_bps(race.racers[i].equity);
        race.pos_hist[t][i] = (race.racers[i].position / 10) as i8;
    }

    race.tick = (t + 1) as u16;
    race.last_price = price;
    race.last_publish_time = publish_time;
    race.last_tick_slot = slot;

    if t + 1 >= total || (n >= 2 && alive <= 1) {
        finalize(race, now);
    }
}

/// Survivors rank by equity; the liquidated rank by how long they lasted.
fn beats(a: &Racer, b: &Racer) -> bool {
    let (a_alive, b_alive) = (a.ko_tick == 0, b.ko_tick == 0);
    if a_alive != b_alive {
        return a_alive;
    }
    if a_alive {
        a.equity > b.equity
    } else {
        a.ko_tick > b.ko_tick
    }
}

fn finalize(race: &mut Race, now: i64) {
    let n = (race.racer_count as usize).min(MAX_RACERS);
    for i in 0..n {
        let mut rank = 1u8;
        for j in 0..n {
            if j == i {
                continue;
            }
            let (a, b) = (&race.racers[j], &race.racers[i]);
            if beats(a, b) || (!beats(b, a) && j < i) {
                rank += 1;
            }
        }
        race.racers[i].rank = rank;
        if rank == 1 {
            race.winner = i as u8;
        }
    }
    race.end_ts = now;
    race.status = RACE_FINISHED;
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::genome::{hatch_genome, splitmix64};
    use anchor_lang::__private::bytemuck::Zeroable;

    fn genome(seed: &mut u64) -> [i8; GENOME_LEN] {
        let mut r = [0u8; 32];
        for c in r.chunks_mut(8) {
            c.copy_from_slice(&splitmix64(seed).to_le_bytes());
        }
        hatch_genome(&r)
    }

    fn new_race(n: usize, leverage: u16, total: u16, seed: &mut u64) -> Box<Race> {
        let mut race: Box<Race> = Box::new(Race::zeroed());
        race.racer_count = n as u8;
        race.max_racers = n as u8;
        race.leverage = leverage;
        race.fee_nano = 2000;
        race.total_ticks = total;
        race.tick_ms = 250;
        race.min_tick_slots = 15;
        for i in 0..n {
            race.racers[i].genome = genome(seed);
        }
        race
    }

    /// Random walk with a typical per-tick move of `sigma` (units of 1e-9).
    fn next_price(p: i64, sigma: i64, seed: &mut u64) -> i64 {
        let mut s = 0i64;
        for _ in 0..4 {
            s += (splitmix64(seed) % 2001) as i64 - 1000;
        }
        // sum of four uniforms on [-1000, 1000] has std ~1155
        let r = s * sigma / 1155;
        p + (p as i128 * r as i128 / 1_000_000_000) as i64
    }

    #[test]
    fn race_runs_to_completion_and_ranks_everyone() {
        let mut seed = 42u64;
        let mut race = new_race(6, 500, 240, &mut seed);
        let mut p = 6_924_604_797i64;
        begin(&mut race, p, 0, 0, 100);
        let mut ticks = 0;
        while race.status == RACE_LIVE && ticks < 1000 {
            p = next_price(p, 30_000, &mut seed);
            run_tick(&mut race, p, 0, ticks, 100 + ticks as i64);
            ticks += 1;
        }
        assert_eq!(race.status, RACE_FINISHED);
        assert!(race.tick <= 240);
        let mut ranks: Vec<u8> = (0..6).map(|i| race.racers[i].rank).collect();
        ranks.sort();
        assert_eq!(ranks, vec![1, 2, 3, 4, 5, 6]);
        assert_eq!(race.racers[race.winner as usize].rank, 1);
        // extra ticks after the finish change nothing
        let snapshot = race.racers[0].equity;
        run_tick(&mut race, p * 2, 0, 9999, 9999);
        assert_eq!(race.racers[0].equity, snapshot);
    }

    #[test]
    fn flat_price_costs_only_trading_fees() {
        let mut seed = 3u64;
        let mut race = new_race(4, 500, 60, &mut seed);
        begin(&mut race, 1_000_000_000, 0, 0, 0);
        for t in 0..60 {
            run_tick(&mut race, 1_000_000_000, 0, t, t as i64);
        }
        assert_eq!(race.status, RACE_FINISHED);
        for i in 0..4 {
            assert!(race.racers[i].equity <= sim::EQ_START);
            assert!(race.racers[i].equity > sim::EQ_START / 2);
        }
    }

    #[test]
    fn last_one_standing_ends_the_race_early() {
        let mut seed = 5u64;
        let mut race = new_race(2, 5000, 240, &mut seed);
        // one always-long creature, one that never trades
        race.racers[0].genome = [0; GENOME_LEN];
        race.racers[0].genome[sim::OUT_BIAS] = 127;
        race.racers[1].genome = [0; GENOME_LEN];
        let mut p = 1_000_000_000i64;
        begin(&mut race, p, 0, 0, 0);
        for t in 0..240 {
            p -= p / 100; // -1% a tick at 5000x wipes the long out
            run_tick(&mut race, p, 0, t, t as i64);
            if race.status != RACE_LIVE {
                break;
            }
        }
        assert_eq!(race.status, RACE_FINISHED);
        assert!(race.tick < 240);
        assert_ne!(race.racers[0].ko_tick, 0);
        assert_eq!(race.winner, 1);
        assert_eq!(race.racers[1].rank, 1);
    }

    /// Not an assertion test: prints outcome statistics used to tune leverage
    /// and fee defaults. Run with `cargo test tuning -- --nocapture --ignored`.
    #[test]
    #[ignore]
    fn tuning_report() {
        for &(lev, sigma) in &[(250u16, 30_000i64), (750, 30_000), (2000, 30_000), (750, 60_000)] {
            let mut seed = 1234u64;
            let (mut kos, mut total, mut early) = (0u32, 0u32, 0u32);
            let mut finals: Vec<i64> = Vec::new();
            let mut exposure = 0i64;
            let mut flips = 0u64;
            let mut winners: Vec<i64> = Vec::new();
            for _ in 0..400 {
                let mut race = new_race(6, lev, 240, &mut seed);
                let mut p = 6_924_604_797i64;
                begin(&mut race, p, 0, 0, 0);
                for t in 0..240 {
                    p = next_price(p, sigma, &mut seed);
                    run_tick(&mut race, p, 0, t, t as i64);
                    for i in 0..6 {
                        exposure += (race.racers[i].position as i64).abs();
                    }
                    if race.status != RACE_LIVE {
                        break;
                    }
                }
                if race.tick < 240 {
                    early += 1;
                }
                for i in 0..6 {
                    total += 1;
                    if race.racers[i].ko_tick != 0 {
                        kos += 1;
                    }
                    finals.push(race.racers[i].equity);
                    flips += race.racers[i].flips as u64;
                }
                winners.push(race.racers[race.winner as usize].equity);
            }
            finals.sort();
            winners.sort();
            let pct = |v: &Vec<i64>, q: usize| v[v.len() * q / 100] as f64 / 10_000.0;
            println!(
                "lev={lev} sigma={sigma}: KO {:.1}% early-finish {:.1}% | equity% p10 {:.0} p50 {:.0} p90 {:.0} | winner% p50 {:.0} p90 {:.0} | mean |pos| {:.0}% | flips/creature {:.1}",
                kos as f64 * 100.0 / total as f64,
                early as f64 * 100.0 / 400.0,
                pct(&finals, 10), pct(&finals, 50), pct(&finals, 90),
                pct(&winners, 50), pct(&winners, 90),
                exposure as f64 / (400.0 * 240.0 * 6.0) / 10.0,
                flips as f64 / total as f64,
            );
        }
    }
}
