use anchor_lang::prelude::*;

#[constant]
pub const CONFIG_SEED: &[u8] = b"config";
#[constant]
pub const POOL_SEED: &[u8] = b"pool";
#[constant]
pub const VAULT_SEED: &[u8] = b"vault";
#[constant]
pub const LP_MINT_SEED: &[u8] = b"lp_mint";
#[constant]
pub const TEST_USDC_SEED: &[u8] = b"test_usdc";
#[constant]
pub const MINT_AUTHORITY_SEED: &[u8] = b"mint_authority";
#[constant]
pub const MARKET_SEED: &[u8] = b"market";
#[constant]
pub const USER_SEED: &[u8] = b"user";
#[constant]
pub const POSITION_SEED: &[u8] = b"position";

/// ATM factor 1/sqrt(2*pi) scaled by 1e7 (the only math constant, SPEC 2).
#[constant]
pub const ATM_FACTOR_1E7: u128 = 3_989_423;

/// `mulligan_window_index` value for a trade without mulligan.
#[constant]
pub const NO_MULLIGAN: u8 = 255;

/// Number of mulligan window slots per market.
pub const MAX_MULLIGAN_WINDOWS: usize = 4;
/// Maximum symbol length in bytes.
pub const MAX_SYMBOL_LEN: usize = 8;
/// USDC, LP and test USDC decimals.
pub const TOKEN_DECIMALS: u8 = 6;
/// Prices are stored with 8 decimals.
pub const PRICE_DECIMALS: i32 = 8;
/// Basis-point denominator.
pub const BPS_DENOMINATOR: u128 = 10_000;
/// Seconds in a day, for the mulligan window day fraction.
pub const SECONDS_PER_DAY: u128 = 86_400;
