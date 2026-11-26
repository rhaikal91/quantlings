use anchor_lang::prelude::*;

#[error_code]
pub enum QError {
    #[msg("Creature is still incubating")]
    NotReady,
    #[msg("Creature is not waiting for randomness")]
    NotIncubating,
    #[msg("Only the owner can do this")]
    NotOwner,
    #[msg("Randomness request is too recent to retry")]
    RetryTooSoon,
    #[msg("Parents must be two different creatures")]
    SameParent,
    #[msg("Parent does not match the pending child")]
    WrongParent,
    #[msg("This creature has reached its breeding limit")]
    BreedLimit,
    #[msg("Creature is not listed for sale")]
    NotListed,
    #[msg("Listing price changed")]
    PriceMismatch,
    #[msg("Invalid race parameters")]
    BadRaceParams,
    #[msg("Race is not open")]
    RaceNotOpen,
    #[msg("Race is not live")]
    RaceNotLive,
    #[msg("Race has not finished")]
    RaceNotFinished,
    #[msg("Race is not settled")]
    RaceNotSettled,
    #[msg("Race is full")]
    RaceFull,
    #[msg("Race needs at least one creature")]
    RaceEmpty,
    #[msg("Creature already entered this race")]
    AlreadyEntered,
    #[msg("Only the creator can start a race that is not full")]
    NotCreator,
    #[msg("Wrong price feed account")]
    WrongFeed,
    #[msg("Price feed account is not a live oracle update")]
    BadFeed,
    #[msg("Price feed is stale")]
    StaleFeed,
    #[msg("Account list does not match the race line-up")]
    BadRemainingAccounts,
    #[msg("Invalid bet")]
    BadBet,
    #[msg("Bets are still unclaimed")]
    BetsOutstanding,
    #[msg("Not a race account owned by this program")]
    BadRaceAccount,
    #[msg("Math overflow")]
    Overflow,
    #[msg("Races can only be delegated to an approved rollup validator")]
    BadValidator,
}
