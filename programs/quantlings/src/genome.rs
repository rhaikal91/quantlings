//! Turning 32 bytes of verifiable randomness into genomes.

use crate::constants::GENOME_LEN;
use crate::sim::{N_HID, N_IN, N_WEIGHTS, OUT_BIAS, OUT_W};

pub fn splitmix64(state: &mut u64) -> u64 {
    *state = state.wrapping_add(0x9E37_79B9_7F4A_7C15);
    let mut z = *state;
    z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
    z ^ (z >> 31)
}

/// Four splitmix streams, one per 8 bytes of randomness, used round-robin so
/// every byte of the VRF output influences the genome.
pub struct Rng {
    streams: [u64; 4],
    next: usize,
}

impl Rng {
    pub fn new(randomness: &[u8; 32]) -> Self {
        let mut streams = [0u64; 4];
        for (i, s) in streams.iter_mut().enumerate() {
            let mut b = [0u8; 8];
            b.copy_from_slice(&randomness[i * 8..i * 8 + 8]);
            *s = u64::from_le_bytes(b);
        }
        Rng { streams, next: 0 }
    }

    pub fn next_u64(&mut self) -> u64 {
        let k = self.next & 3;
        self.next = self.next.wrapping_add(1);
        splitmix64(&mut self.streams[k])
    }

    fn gene(&mut self) -> i8 {
        let g = (self.next_u64() >> 32) as u8 as i8;
        if g == i8::MIN {
            -127
        } else {
            g
        }
    }
}

pub fn hatch_genome(randomness: &[u8; 32]) -> [i8; GENOME_LEN] {
    let mut rng = Rng::new(randomness);
    let mut out = [0i8; GENOME_LEN];
    for g in out.iter_mut() {
        *g = rng.gene();
    }
    out
}

/// Crossover keeps each hidden neuron intact (its eight input weights and its
/// output weight travel together), then applies light mutation.
pub fn breed_genome(
    a: &[i8; GENOME_LEN],
    b: &[i8; GENOME_LEN],
    randomness: &[u8; 32],
) -> [i8; GENOME_LEN] {
    let mut rng = Rng::new(randomness);
    let mut out = [0i8; GENOME_LEN];

    for j in 0..N_HID {
        let src = if rng.next_u64() & 1 == 0 { a } else { b };
        for i in 0..N_IN {
            out[j * N_IN + i] = src[j * N_IN + i];
        }
        out[OUT_W + j] = src[OUT_W + j];
    }
    out[OUT_BIAS] = if rng.next_u64() & 1 == 0 { a[OUT_BIAS] } else { b[OUT_BIAS] };
    for i in N_WEIGHTS..GENOME_LEN {
        out[i] = if rng.next_u64() & 1 == 0 { a[i] } else { b[i] };
    }

    for g in out.iter_mut() {
        let roll = rng.next_u64();
        if roll % 8 == 0 {
            let delta = ((roll >> 8) % 49) as i32 - 24;
            *g = (*g as i32 + delta).clamp(-127, 127) as i8;
        } else if (roll >> 20) % 64 == 0 {
            *g = rng.gene();
        }
    }
    out
}
