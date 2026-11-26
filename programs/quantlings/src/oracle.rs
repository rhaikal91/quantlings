//! Reading MagicBlock pricing-oracle feeds inside the rollup.
//!
//! Feeds are `PriceUpdateV3` accounts owned by the oracle program, laid out
//! like Pyth's `PriceUpdateV2`. Only price *ratios* are used by the race, so
//! the feed's exponent never enters the maths.

use anchor_lang::prelude::*;

use crate::constants::*;
use crate::error::QError;

/// Anchor discriminator of the oracle's `PriceUpdateV3` account.
pub const PRICE_UPDATE_DISCRIMINATOR: [u8; 8] = [0xea, 0xa1, 0x0e, 0x24, 0xac, 0xef, 0x0f, 0xe8];

#[derive(AnchorDeserialize)]
pub enum VerificationLevel {
    Partial { num_signatures: u8 },
    Full,
}

#[derive(AnchorDeserialize)]
pub struct PriceFeedMessage {
    pub feed_id: [u8; 32],
    pub price: i64,
    pub conf: u64,
    pub exponent: i32,
    pub publish_time: i64,
    pub prev_publish_time: i64,
    pub ema_price: i64,
    pub ema_conf: u64,
}

#[derive(AnchorDeserialize)]
pub struct PriceUpdate {
    pub write_authority: Pubkey,
    pub verification_level: VerificationLevel,
    pub price_message: PriceFeedMessage,
    pub posted_slot: u64,
}

pub struct Price {
    pub price: i64,
    pub publish_time: i64,
}

/// Canonical feed address for a Pyth Lazer id.
pub fn feed_address(lazer_id: u32) -> Pubkey {
    let id = lazer_id.to_string();
    Pubkey::find_program_address(
        &[ORACLE_FEED_SEED, ORACLE_PROVIDER, id.as_bytes()],
        &ORACLE_PROGRAM_ID,
    )
    .0
}

/// Decode a feed and check it is a real republisher update: owned by the
/// oracle program, the right account type, self-identifying, posted at least
/// once, and carrying a positive price.
pub fn read_price(feed: &AccountInfo) -> Result<Price> {
    require_keys_eq!(*feed.owner, ORACLE_PROGRAM_ID, QError::BadFeed);
    let data = feed.try_borrow_data()?;
    require!(data.len() > 8, QError::BadFeed);
    require!(data[..8] == PRICE_UPDATE_DISCRIMINATOR, QError::BadFeed);
    let update = PriceUpdate::deserialize(&mut &data[8..]).map_err(|_| error!(QError::BadFeed))?;
    require!(update.price_message.feed_id == feed.key.to_bytes(), QError::BadFeed);
    require!(update.posted_slot > 0, QError::BadFeed);
    require!(update.price_message.price > 0, QError::BadFeed);
    Ok(Price {
        price: update.price_message.price,
        publish_time: update.price_message.publish_time,
    })
}
