use anchor_lang::prelude::*;

/// Program errors. Order is fixed by SPEC 3.5 (codes start at 6000).
#[error_code]
pub enum MulliganError {
    #[msg("Protocol is paused")]
    Paused,
    #[msg("Signer is not authorized for this action")]
    Unauthorized,
    #[msg("Price update does not match the market feed or is not fully verified")]
    InvalidFeed,
    #[msg("Price update is older than the maximum price age")]
    StalePrice,
    #[msg("Price was published before the request")]
    PriceBeforeRequest,
    #[msg("Price was published after the fill deadline")]
    FillTooLate,
    #[msg("Price confidence interval is too wide")]
    ConfidenceTooWide,
    #[msg("Position status does not allow this action")]
    InvalidStatus,
    #[msg("Mulligan window has closed")]
    MulliganWindowClosed,
    #[msg("Mulligan window is disabled")]
    MulliganWindowDisabled,
    #[msg("Leverage is out of range")]
    LeverageOutOfRange,
    #[msg("Collateral is below the market minimum")]
    CollateralTooSmall,
    #[msg("Position size exceeds the market maximum")]
    PositionTooLarge,
    #[msg("Position is not liquidatable")]
    NotLiquidatable,
    #[msg("Request cannot be cancelled yet")]
    CancelTooEarly,
    #[msg("Sigma change exceeds the maximum step")]
    SigmaStepTooLarge,
    #[msg("Sigma is below the market floor")]
    SigmaBelowFloor,
    #[msg("Faucet cooldown has not elapsed")]
    FaucetCooldown,
    #[msg("Withdrawal exceeds free pool liquidity")]
    WithdrawExceedsFree,
    #[msg("Math overflow")]
    MathOverflow,
    #[msg("Nonce does not match the user's next nonce")]
    InvalidNonce,
    #[msg("Invalid parameters")]
    InvalidParams,
    #[msg("Invalid price")]
    InvalidPrice,
}
