//! Pyth price normalization and confidence checks.

use anchor_lang::prelude::*;

use super::fixed::{mul, pow10, to_u64};
use crate::constants::{BPS_DENOMINATOR, PRICE_DECIMALS};
use crate::errors::MulliganError;

/// Scales an unsigned Pyth magnitude with `exponent` to 8 decimals (floor).
fn scale_to_e8(value: u128, exponent: i32) -> Result<u128> {
    let shift = exponent
        .checked_add(PRICE_DECIMALS)
        .ok_or_else(|| error!(MulliganError::InvalidPrice))?;
    if shift >= 0 {
        let factor = pow10(shift.unsigned_abs()).ok_or_else(|| error!(MulliganError::MathOverflow))?;
        mul(value, factor)
    } else {
        Ok(match pow10(shift.unsigned_abs()) {
            Some(divisor) => value / divisor,
            None => 0,
        })
    }
}

/// `normalize(price, exponent)` to 8 decimals (floor); the result must be positive.
pub fn normalize_price_e8(price: i64, exponent: i32) -> Result<u64> {
    require!(price > 0, MulliganError::InvalidPrice);
    let scaled = to_u64(scale_to_e8(price as u128, exponent)?)?;
    require!(scaled > 0, MulliganError::InvalidPrice);
    Ok(scaled)
}

/// Confidence interval scaled to 8 decimals (floor).
pub fn normalize_conf_e8(conf: u64, exponent: i32) -> Result<u128> {
    scale_to_e8(conf as u128, exponent)
}

/// `conf_e8 * 10_000 <= price_e8 * max_conf_bps`.
pub fn confidence_ok(conf_e8: u128, price_e8: u64, max_conf_bps: u16) -> Result<bool> {
    Ok(mul(conf_e8, BPS_DENOMINATOR)? <= mul(price_e8 as u128, max_conf_bps as u128)?)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_exponents() {
        assert_eq!(normalize_price_e8(14_512_345_678, -8).unwrap(), 14_512_345_678);
        assert_eq!(normalize_price_e8(1_451_234_567_891, -10).unwrap(), 14_512_345_678);
        assert_eq!(normalize_price_e8(14_512_345, -5).unwrap(), 14_512_345_000);
        assert_eq!(normalize_price_e8(145, 0).unwrap(), 14_500_000_000);
        assert_eq!(normalize_price_e8(3, 2).unwrap(), 30_000_000_000);
        assert_eq!(normalize_price_e8(199, -10).unwrap(), 1);
    }

    #[test]
    fn rejects_non_positive_and_overflow() {
        assert!(normalize_price_e8(0, -8).is_err());
        assert!(normalize_price_e8(-5, -8).is_err());
        assert!(normalize_price_e8(99, -10).is_err());
        assert!(normalize_price_e8(1, -60).is_err());
        assert!(normalize_price_e8(i64::MAX, 10).is_err());
    }

    #[test]
    fn confidence_bound() {
        // price 100.00000000, 50 bps -> conf up to 0.5.
        assert!(confidence_ok(50_000_000, 10_000_000_000, 50).unwrap());
        assert!(!confidence_ok(50_000_001, 10_000_000_000, 50).unwrap());
        assert_eq!(normalize_conf_e8(123_456, -10).unwrap(), 1_234);
    }
}
