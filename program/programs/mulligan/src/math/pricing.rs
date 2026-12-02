//! Trade sizing, fees, mulligan premium, reserves and LP share math (SPEC 3.4).

use anchor_lang::prelude::*;

use super::fixed::{add, ceil_div, isqrt, mul, mul_div_floor, sub, to_u64};
use crate::constants::{ATM_FACTOR_1E7, BPS_DENOMINATOR, SECONDS_PER_DAY};
use crate::errors::MulliganError;

/// Scale removed after `size * atm * sigma * sqrt` (1e7 * 1e4 bps * 1e6 / 1e6 left).
const PREMIUM_T1_DIVISOR: u128 = 100_000_000_000; // 10^11
/// Scale removed after `t2 * markup_bps` (1e6 left from t2 * 1e4 bps).
const PREMIUM_T2_DIVISOR: u128 = 10_000_000_000; // 10^10

/// `size_usd = collateral * leverage_x10 / 10` (floor).
pub fn size_usd(collateral: u64, leverage_x10: u16) -> Result<u64> {
    to_u64(mul_div_floor(collateral as u128, leverage_x10 as u128, 10)?)
}

/// `fee(size, bps) = ceil_div(size * bps, 10_000)`.
pub fn fee(size: u64, bps: u16) -> Result<u64> {
    to_u64(ceil_div(mul(size as u128, bps as u128)?, BPS_DENOMINATOR)?)
}

/// Mulligan premium for `size` over a window with `sqrt_day_fraction_1e6`.
pub fn premium(
    size: u64,
    sigma_daily_bps: u32,
    sqrt_day_fraction_1e6: u32,
    mulligan_markup_bps: u32,
) -> Result<u64> {
    let t1 = mul(
        mul(mul(size as u128, ATM_FACTOR_1E7)?, sigma_daily_bps as u128)?,
        sqrt_day_fraction_1e6 as u128,
    )?;
    let t2 = ceil_div(t1, PREMIUM_T1_DIVISOR)?;
    to_u64(ceil_div(mul(t2, mulligan_markup_bps as u128)?, PREMIUM_T2_DIVISOR)?)
}

/// Highest sigma reachable with one `set_sigma` step: `sigma + ceil(sigma * step / 10_000)`.
pub fn stepped_sigma(sigma_daily_bps: u32, sigma_max_step_bps: u32) -> Result<u32> {
    let step = ceil_div(
        mul(sigma_daily_bps as u128, sigma_max_step_bps as u128)?,
        BPS_DENOMINATOR,
    )?;
    u32::try_from(add(sigma_daily_bps as u128, step)?).map_err(|_| error!(MulliganError::MathOverflow))
}

/// Premium escrowed at request time, priced with the stepped sigma.
pub fn max_premium(
    size: u64,
    sigma_daily_bps: u32,
    sigma_max_step_bps: u32,
    sqrt_day_fraction_1e6: u32,
    mulligan_markup_bps: u32,
) -> Result<u64> {
    premium(
        size,
        stepped_sigma(sigma_daily_bps, sigma_max_step_bps)?,
        sqrt_day_fraction_1e6,
        mulligan_markup_bps,
    )
}

/// Whether `new` is within one step of `old`: `|new - old| <= ceil(old * step / 10_000)`.
pub fn sigma_step_ok(old: u32, new: u32, sigma_max_step_bps: u32) -> Result<bool> {
    let step = ceil_div(mul(old as u128, sigma_max_step_bps as u128)?, BPS_DENOMINATOR)?;
    let diff = (old as u128).abs_diff(new as u128);
    Ok(diff <= step)
}

/// Pool reserve for an open position.
pub fn reserve(size: u64, max_profit_bps: u16, mulligan_cap: u64) -> Result<u64> {
    let profit = mul_div_floor(size as u128, max_profit_bps as u128, BPS_DENOMINATOR)?;
    to_u64(add(profit, mulligan_cap as u128)?)
}

/// `floor(sqrt(seconds / 86_400) * 1e6)`, exact: `isqrt(floor(seconds * 1e12 / 86_400))`.
pub fn sqrt_day_fraction_1e6(seconds: u32) -> Result<u32> {
    let scaled = mul(seconds as u128, 1_000_000_000_000)? / SECONDS_PER_DAY;
    u32::try_from(isqrt(scaled)).map_err(|_| error!(MulliganError::MathOverflow))
}

/// Split of a fee or premium: `(protocol, lp)`, protocol share rounded up.
pub fn protocol_split(amount: u64, protocol_share_bps: u16) -> Result<(u64, u64)> {
    let protocol = to_u64(ceil_div(
        mul(amount as u128, protocol_share_bps as u128)?,
        BPS_DENOMINATOR,
    )?)?;
    let protocol = protocol.min(amount);
    Ok((protocol, amount - protocol))
}

/// LP shares minted for a deposit.
pub fn lp_shares_for_deposit(amount: u64, supply: u64, total_assets: u64) -> Result<u64> {
    if supply == 0 {
        return Ok(amount);
    }
    require!(total_assets > 0, MulliganError::MathOverflow);
    to_u64(mul_div_floor(amount as u128, supply as u128, total_assets as u128)?)
}

/// USDC returned for burning `shares`.
pub fn lp_amount_for_withdraw(shares: u64, supply: u64, total_assets: u64) -> Result<u64> {
    require!(supply > 0, MulliganError::MathOverflow);
    to_u64(mul_div_floor(shares as u128, total_assets as u128, supply as u128)?)
}

/// `(total_assets - amount) * max_utilization_bps >= reserved * 10_000`.
pub fn withdraw_keeps_utilization(
    total_assets: u64,
    amount: u64,
    reserved: u64,
    max_utilization_bps: u16,
) -> Result<bool> {
    let Some(left) = total_assets.checked_sub(amount) else {
        return Ok(false);
    };
    Ok(mul(left as u128, max_utilization_bps as u128)?
        >= mul(reserved as u128, BPS_DENOMINATOR)?)
}

/// `side_oi + size <= total_assets * max_oi_bps / 10_000`.
pub fn oi_ok(side_oi: u64, size: u64, total_assets: u64, max_oi_bps: u16) -> Result<bool> {
    let cap = mul_div_floor(total_assets as u128, max_oi_bps as u128, BPS_DENOMINATOR)?;
    Ok(add(side_oi as u128, size as u128)? <= cap)
}

/// `reserved + reserve <= total_assets * max_utilization_bps / 10_000`.
pub fn utilization_ok(
    reserved: u64,
    reserve: u64,
    total_assets: u64,
    max_utilization_bps: u16,
) -> Result<bool> {
    let cap = mul_div_floor(
        total_assets as u128,
        max_utilization_bps as u128,
        BPS_DENOMINATOR,
    )?;
    Ok(add(reserved as u128, reserve as u128)? <= cap)
}

/// Escrow for a request: collateral + open fee + max premium.
pub fn escrow_for(collateral: u64, open_fee: u64, max_premium: u64) -> Result<u64> {
    to_u64(add(add(collateral as u128, open_fee as u128)?, max_premium as u128)?)
}

/// Charges at fill, capped by what was escrowed: `(fee, premium, leftover)`.
pub fn fill_charges(escrow: u64, collateral: u64, fee: u64, premium: u64) -> Result<(u64, u64, u64)> {
    let room = to_u64(sub(escrow as u128, collateral as u128)?)?;
    let fee = fee.min(room);
    let premium = premium.min(room - fee);
    Ok((fee, premium, room - fee - premium))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn spec_check_value() {
        let sqrt = sqrt_day_fraction_1e6(600).unwrap();
        assert_eq!(sqrt, 83_333);
        // SPEC 3.4 formula gives 1_980_741 (about $1.98).
        assert_eq!(premium(1_000_000_000, 331, sqrt, 18_000).unwrap(), 1_980_741);
    }

    #[test]
    fn sqrt_day_fraction_values() {
        assert_eq!(sqrt_day_fraction_1e6(3_600).unwrap(), 204_124);
        assert_eq!(sqrt_day_fraction_1e6(86_400).unwrap(), 1_000_000);
        assert_eq!(sqrt_day_fraction_1e6(21_600).unwrap(), 500_000);
        assert_eq!(sqrt_day_fraction_1e6(0).unwrap(), 0);
    }

    #[test]
    fn size_and_fee() {
        assert_eq!(size_usd(100_000_000, 100).unwrap(), 1_000_000_000);
        assert_eq!(size_usd(1_000_001, 25).unwrap(), 2_500_002);
        assert_eq!(size_usd(3, 15).unwrap(), 4);
        assert_eq!(fee(1_000_000_000, 6).unwrap(), 600_000);
        assert_eq!(fee(1, 6).unwrap(), 1);
        assert_eq!(fee(0, 6).unwrap(), 0);
    }

    #[test]
    fn stepped_sigma_rounds_up() {
        assert_eq!(stepped_sigma(331, 2_500).unwrap(), 331 + 83);
        assert_eq!(stepped_sigma(400, 2_500).unwrap(), 500);
        assert!(sigma_step_ok(400, 500, 2_500).unwrap());
        assert!(!sigma_step_ok(400, 501, 2_500).unwrap());
        assert!(sigma_step_ok(400, 300, 2_500).unwrap());
        assert!(!sigma_step_ok(400, 299, 2_500).unwrap());
    }

    #[test]
    fn max_premium_exceeds_premium() {
        let p = premium(1_000_000_000, 331, 83_333, 18_000).unwrap();
        let m = max_premium(1_000_000_000, 331, 2_500, 83_333, 18_000).unwrap();
        assert!(m > p);
        assert_eq!(m, premium(1_000_000_000, 414, 83_333, 18_000).unwrap());
    }

    #[test]
    fn reserve_includes_mulligan_cap() {
        assert_eq!(reserve(1_000_000_000, 10_000, 0).unwrap(), 1_000_000_000);
        assert_eq!(reserve(1_000_000_000, 10_000, 100_000_000).unwrap(), 1_100_000_000);
        assert_eq!(reserve(999, 5_000, 0).unwrap(), 499);
    }

    #[test]
    fn protocol_split_rounds_protocol_up() {
        assert_eq!(protocol_split(600_000, 2_500).unwrap(), (150_000, 450_000));
        assert_eq!(protocol_split(1, 2_500).unwrap(), (1, 0));
        assert_eq!(protocol_split(0, 2_500).unwrap(), (0, 0));
        assert_eq!(protocol_split(7, 0).unwrap(), (0, 7));
    }

    #[test]
    fn lp_share_math() {
        assert_eq!(lp_shares_for_deposit(1_000, 0, 0).unwrap(), 1_000);
        assert_eq!(lp_shares_for_deposit(1_000, 2_000, 4_000).unwrap(), 500);
        assert_eq!(lp_shares_for_deposit(999, 1_000, 3_000).unwrap(), 333);
        assert!(lp_shares_for_deposit(1, 10, 0).is_err());
        assert_eq!(lp_amount_for_withdraw(500, 2_000, 4_001).unwrap(), 1_000);
        assert!(lp_amount_for_withdraw(1, 0, 10).is_err());
    }

    #[test]
    fn withdraw_utilization_bound() {
        // 10_000 assets, 4_000 reserved, 80% max: free = 10_000 - 4_000 / 0.8 = 5_000.
        assert!(withdraw_keeps_utilization(10_000, 5_000, 4_000, 8_000).unwrap());
        assert!(!withdraw_keeps_utilization(10_000, 5_001, 4_000, 8_000).unwrap());
        assert!(!withdraw_keeps_utilization(10, 11, 0, 8_000).unwrap());
    }

    #[test]
    fn oi_and_utilization_caps() {
        assert!(oi_ok(0, 250, 1_000, 2_500).unwrap());
        assert!(!oi_ok(1, 250, 1_000, 2_500).unwrap());
        assert!(utilization_ok(700, 100, 1_000, 8_000).unwrap());
        assert!(!utilization_ok(701, 100, 1_000, 8_000).unwrap());
    }

    #[test]
    fn fill_charges_cap_at_escrow() {
        assert_eq!(fill_charges(130, 100, 10, 15).unwrap(), (10, 15, 5));
        assert_eq!(fill_charges(120, 100, 10, 15).unwrap(), (10, 10, 0));
        assert_eq!(fill_charges(105, 100, 10, 15).unwrap(), (5, 0, 0));
        assert!(fill_charges(99, 100, 0, 0).is_err());
    }

    #[test]
    fn overflow_is_an_error() {
        assert!(premium(u64::MAX, u32::MAX, u32::MAX, u32::MAX).is_err());
    }
}
