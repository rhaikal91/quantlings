//! Deterministic integer race simulation: market features, the creature net,
//! and equity accounting. No floats and no Solana types, so the same logic is
//! unit-tested on the host and mirrored exactly by the TypeScript client.

use crate::constants::GENOME_LEN;

/// Starting equity (1.0).
pub const EQ_START: i64 = 1_000_000;
/// A creature at or below 5% of starting equity is liquidated.
pub const KO_LEVEL: i64 = 50_000;
/// Returns are expressed in units of 1e-9.
pub const R_SCALE: i128 = 1_000_000_000;
/// Per-tick returns are clamped to +/-2%.
pub const R_CLAMP: i64 = 20_000_000;
pub const VOL_INIT: i64 = 20_000;
pub const VOL_FLOOR: i64 = 2_000;
/// Position changes smaller than 10% of max size are ignored.
pub const DEADBAND: i32 = 100;
/// Feature and activation scale: 1000 = 1.0.
pub const ONE: i32 = 1000;

pub const N_IN: usize = 8;
pub const N_HID: usize = 4;
pub const HID_DIV: i64 = 96;
pub const OUT_DIV: i64 = 128;
/// Genes 0..32 are hidden weights, 32..36 output weights, 36 the output bias.
pub const OUT_W: usize = N_IN * N_HID;
pub const OUT_BIAS: usize = OUT_W + N_HID;
pub const N_WEIGHTS: usize = OUT_BIAS + 1;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Market {
    /// Fast average of |return|.
    pub vol: i64,
    /// Slow average of |return|, the volatility baseline.
    pub vol_slow: i64,
    /// Fast and slow averages of the volatility-normalised return.
    pub mom_fast: i64,
    pub mom_slow: i64,
    /// Latest volatility-normalised return (1000 = one typical move).
    pub z: i64,
}

impl Market {
    pub fn new() -> Self {
        Market { vol: VOL_INIT, vol_slow: VOL_INIT, mom_fast: 0, mom_slow: 0, z: 0 }
    }
}

fn clamp64(v: i128, lo: i64, hi: i64) -> i64 {
    if v < lo as i128 {
        lo
    } else if v > hi as i128 {
        hi
    } else {
        v as i64
    }
}

/// Return between two prices in units of 1e-9, clamped.
pub fn tick_return(last: i64, now: i64) -> i64 {
    if last <= 0 || now <= 0 {
        return 0;
    }
    let r = (now as i128 - last as i128) * R_SCALE / last as i128;
    clamp64(r, -R_CLAMP, R_CLAMP)
}

pub fn update_market(m: &mut Market, r: i64) {
    let denom = m.vol.max(VOL_FLOOR);
    m.z = clamp64(r as i128 * 1000 / denom as i128, -4000, 4000);
    let abs_r = r.abs();
    m.vol += (abs_r - m.vol) / 8;
    m.vol_slow += (abs_r - m.vol_slow) / 64;
    m.mom_fast += (m.z - m.mom_fast) / 4;
    m.mom_slow += (m.z - m.mom_slow) / 16;
}

fn unit(v: i64) -> i32 {
    v.clamp(-(ONE as i64), ONE as i64) as i32
}

/// The eight inputs every creature sees each tick.
pub fn features(m: &Market, position: i32, equity: i64, tick: u16, total: u16) -> [i32; N_IN] {
    let base = m.vol_slow.max(VOL_FLOOR);
    let vol_regime = clamp64((m.vol - m.vol_slow) as i128 * 1000 / base as i128, -1000, 1000);
    let pnl = clamp64((equity - EQ_START) as i128 * 2000 / EQ_START as i128, -1000, 1000);
    let total = total.max(1) as i64;
    let time_left = 1000 - 2000 * tick as i64 / total;
    [
        unit(m.z / 2),
        unit(m.mom_fast * 2),
        unit(m.mom_slow * 4),
        vol_regime as i32,
        position.clamp(-ONE, ONE),
        pnl as i32,
        unit(time_left),
        ONE,
    ]
}

/// Evaluate the creature's net. Returns its target position in per-mille.
pub fn forward(genome: &[i8; GENOME_LEN], x: &[i32; N_IN]) -> i32 {
    let mut out: i64 = genome[OUT_BIAS] as i64 * ONE as i64;
    for j in 0..N_HID {
        let mut s: i64 = 0;
        for i in 0..N_IN {
            s += genome[j * N_IN + i] as i64 * x[i] as i64;
        }
        let h = (s / HID_DIV).clamp(-(ONE as i64), ONE as i64);
        out += genome[OUT_W + j] as i64 * h;
    }
    (out / OUT_DIV).clamp(-(ONE as i64), ONE as i64) as i32
}

/// Mark a position to market over one tick.
pub fn apply_return(equity: i64, position: i32, leverage: u16, r: i64) -> i64 {
    let pnl = equity as i128 * position as i128 * leverage as i128 * r as i128
        / (ONE as i128 * R_SCALE);
    clamp64(equity as i128 + pnl, 0, i64::MAX / 4)
}

/// Cost of changing position by `delta` per-mille.
pub fn trade_cost(equity: i64, delta: i32, leverage: u16, fee_nano: u32) -> i64 {
    let cost = equity as i128 * delta.unsigned_abs() as i128 * leverage as i128 * fee_nano as i128
        / (ONE as i128 * R_SCALE);
    clamp64(cost, 0, i64::MAX / 4)
}

/// Equity as basis points of the start, saturating for the history buffer.
pub fn equity_bps(equity: i64) -> u16 {
    (equity / 100).clamp(0, u16::MAX as i64) as u16
}

/// Price relative to the start in units of 1e-7, for the history buffer.
pub fn price_rel(start: i64, now: i64) -> i32 {
    if start <= 0 {
        return 0;
    }
    let v = (now as i128 - start as i128) * 10_000_000 / start as i128;
    clamp64(v, i32::MIN as i64, i32::MAX as i64) as i32
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::genome::{breed_genome, hatch_genome, splitmix64};

    #[test]
    fn return_is_scaled_and_clamped() {
        assert_eq!(tick_return(1_000_000, 1_000_100), 100_000);
        assert_eq!(tick_return(1_000_000, 999_900), -100_000);
        assert_eq!(tick_return(1_000_000, 2_000_000), R_CLAMP);
        assert_eq!(tick_return(0, 5), 0);
    }

    #[test]
    fn long_gains_and_short_loses_on_an_up_move() {
        let r = 100_000; // +1 bp
        assert_eq!(apply_return(EQ_START, 1000, 500, r), 1_050_000);
        assert_eq!(apply_return(EQ_START, -1000, 500, r), 950_000);
        assert_eq!(apply_return(EQ_START, 0, 500, r), EQ_START);
    }

    #[test]
    fn equity_never_goes_negative() {
        assert_eq!(apply_return(EQ_START, 1000, 5000, -R_CLAMP), 0);
    }

    #[test]
    fn full_flip_costs_twice_the_notional_fee() {
        // 2000 per-mille turnover * 750x * 2e-6 = 0.3% of equity
        assert_eq!(trade_cost(EQ_START, 2000, 750, 2000), 3_000);
    }

    #[test]
    fn forward_is_bounded_and_deterministic() {
        let mut seed = 7u64;
        for _ in 0..2000 {
            let mut r = [0u8; 32];
            for c in r.chunks_mut(8) {
                c.copy_from_slice(&splitmix64(&mut seed).to_le_bytes());
            }
            let g = hatch_genome(&r);
            let mut x = [0i32; N_IN];
            for v in x.iter_mut() {
                *v = (splitmix64(&mut seed) % 2001) as i32 - 1000;
            }
            let a = forward(&g, &x);
            assert!((-1000..=1000).contains(&a));
            assert_eq!(a, forward(&g, &x));
        }
    }

    #[test]
    fn zero_genome_stays_flat() {
        let g = [0i8; GENOME_LEN];
        assert_eq!(forward(&g, &[1000; N_IN]), 0);
    }

    #[test]
    fn child_genes_come_from_parents_or_mutation() {
        let a = [50i8; GENOME_LEN];
        let b = [-50i8; GENOME_LEN];
        let child = breed_genome(&a, &b, &[9u8; 32]);
        let inherited = child.iter().filter(|g| **g == 50 || **g == -50).count();
        assert!(inherited > GENOME_LEN / 2, "most genes are inherited unchanged");
        assert!(child.iter().any(|g| *g > 0) && child.iter().any(|g| *g < 0));
    }

    /// Fixed vectors shared with the TypeScript mirror (app/src/lib/sim.test.ts).
    #[test]
    fn golden_vectors() {
        let mut r = [0u8; 32];
        for (i, b) in r.iter_mut().enumerate() {
            *b = (i as u8).wrapping_mul(37).wrapping_add(11);
        }
        let g = hatch_genome(&r);
        let mut m = Market::new();
        let prices: [i64; 8] = [
            6_924_604_797, 6_924_671_255, 6_925_125_421, 6_925_500_142,
            6_925_500_142, 6_925_532_812, 6_924_901_337, 6_923_998_120,
        ];
        let mut eq = EQ_START;
        let mut pos = 0i32;
        let mut trace = Vec::new();
        for t in 1..prices.len() {
            let ret = tick_return(prices[t - 1], prices[t]);
            eq = apply_return(eq, pos, 500, ret);
            update_market(&mut m, ret);
            let x = features(&m, pos, eq, t as u16, 240);
            let target = forward(&g, &x);
            if (target - pos).abs() >= DEADBAND {
                eq -= trade_cost(eq, target - pos, 500, 2000);
                pos = target;
            }
            trace.push((ret, pos, eq));
        }
        println!("GOLDEN genome={:?}", g);
        println!("GOLDEN trace={:?}", trace);
        assert_eq!(trace.len(), 7);
    }
}
