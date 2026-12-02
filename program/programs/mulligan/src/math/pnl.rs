//! PnL, payouts and liquidation (SPEC 3.4).

use anchor_lang::prelude::*;

use super::fixed::{ceil_div, floor_div, mul, mul_div_floor, to_i64, to_u64};
use crate::constants::BPS_DENOMINATOR;
use crate::errors::MulliganError;
use crate::state::Side;

/// Raw pnl, rounded toward negative infinity.
pub fn raw_pnl(side: Side, size: u64, entry: u64, exit: u64) -> Result<i128> {
    require!(entry > 0, MulliganError::InvalidPrice);
    let move_e8 = match side {
        Side::Long => exit as i128 - entry as i128,
        Side::Short => entry as i128 - exit as i128,
    };
    let numerator = (size as i128)
        .checked_mul(move_e8)
        .ok_or_else(|| error!(MulliganError::MathOverflow))?;
    floor_div(numerator, entry as i128)
}

/// Maximum profit: `size * max_profit_bps / 10_000` (floor).
pub fn profit_cap(size: u64, max_profit_bps: u16) -> Result<i128> {
    Ok(mul_div_floor(size as u128, max_profit_bps as u128, BPS_DENOMINATOR)? as i128)
}

/// Pnl capped at the profit cap, as stored on the position.
pub fn capped_pnl(side: Side, size: u64, entry: u64, exit: u64, max_profit_bps: u16) -> Result<i64> {
    let pnl = raw_pnl(side, size, entry, exit)?;
    to_i64(pnl.min(profit_cap(size, max_profit_bps)?))
}

/// What a settlement moves: payout to the trader, the close fee actually charged, the refund.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Settlement {
    pub payout: u64,
    pub fee_charged: u64,
    pub refund: u64,
}

/// Settles `collateral + pnl + refund - close_fee`, floored at zero.
/// The close fee charged is whatever equity covers, so `payout + fee_charged` never exceeds equity.
fn settle_with_refund(collateral: u64, pnl: i64, refund: u64, close_fee: u64) -> Result<Settlement> {
    let equity = (collateral as i128) + (pnl as i128) + (refund as i128);
    let equity = equity.max(0);
    let fee_charged = (close_fee as i128).min(equity);
    Ok(Settlement {
        payout: to_u64((equity - fee_charged) as u128)?,
        fee_charged: to_u64(fee_charged as u128)?,
        refund,
    })
}

/// `close payout = max(0, collateral + pnl - close_fee)`.
pub fn close_settlement(collateral: u64, pnl: i64, close_fee: u64) -> Result<Settlement> {
    settle_with_refund(collateral, pnl, 0, close_fee)
}

/// `mulligan payout = pnl < 0 ? max(0, collateral + pnl + min(-pnl, mulligan_cap) - close_fee) : close payout`.
pub fn mulligan_settlement(collateral: u64, pnl: i64, mulligan_cap: u64, close_fee: u64) -> Result<Settlement> {
    if pnl >= 0 {
        return close_settlement(collateral, pnl, close_fee);
    }
    let loss = pnl.unsigned_abs();
    settle_with_refund(collateral, pnl, loss.min(mulligan_cap), close_fee)
}

/// `collateral + pnl - close_fee <= ceil_div(size * maintenance_bps, 10_000)`.
pub fn is_liquidatable(
    collateral: u64,
    pnl: i64,
    close_fee: u64,
    size: u64,
    maintenance_bps: u16,
) -> Result<bool> {
    let equity = (collateral as i128) + (pnl as i128) - (close_fee as i128);
    let maintenance = ceil_div(mul(size as u128, maintenance_bps as u128)?, BPS_DENOMINATOR)?;
    Ok(equity <= maintenance as i128)
}

#[cfg(test)]
mod tests {
    use super::*;

    const E8: u64 = 100_000_000;

    #[test]
    fn pnl_long_and_short() {
        let size = 1_000_000_000;
        assert_eq!(raw_pnl(Side::Long, size, 100 * E8, 110 * E8).unwrap(), 100_000_000);
        assert_eq!(raw_pnl(Side::Short, size, 100 * E8, 110 * E8).unwrap(), -100_000_000);
        assert_eq!(raw_pnl(Side::Short, size, 100 * E8, 90 * E8).unwrap(), 100_000_000);
    }

    #[test]
    fn pnl_rounds_toward_negative_infinity() {
        // size 10, entry 3, exit 4 -> 10/3 = 3.33 -> 3 ; exit 2 -> -3.33 -> -4.
        assert_eq!(raw_pnl(Side::Long, 10, 3, 4).unwrap(), 3);
        assert_eq!(raw_pnl(Side::Long, 10, 3, 2).unwrap(), -4);
        assert_eq!(raw_pnl(Side::Short, 10, 3, 4).unwrap(), -4);
        assert_eq!(raw_pnl(Side::Short, 10, 3, 2).unwrap(), 3);
        assert_eq!(raw_pnl(Side::Long, 1, 3, 2).unwrap(), -1);
    }

    #[test]
    fn profit_is_capped() {
        let size = 1_000_000_000;
        assert_eq!(capped_pnl(Side::Long, size, 100 * E8, 300 * E8, 10_000).unwrap(), 1_000_000_000);
        assert_eq!(capped_pnl(Side::Long, size, 100 * E8, 300 * E8, 5_000).unwrap(), 500_000_000);
        assert_eq!(capped_pnl(Side::Long, size, 100 * E8, 50 * E8, 5_000).unwrap(), -500_000_000);
    }

    #[test]
    fn close_payout_floors_at_zero() {
        let s = close_settlement(100, 50, 10).unwrap();
        assert_eq!((s.payout, s.fee_charged, s.refund), (140, 10, 0));
        let s = close_settlement(100, -95, 10).unwrap();
        assert_eq!((s.payout, s.fee_charged), (0, 5));
        let s = close_settlement(100, -150, 10).unwrap();
        assert_eq!((s.payout, s.fee_charged), (0, 0));
    }

    #[test]
    fn mulligan_refund_capped_at_collateral() {
        let s = mulligan_settlement(100, -40, 100, 10).unwrap();
        assert_eq!((s.payout, s.fee_charged, s.refund), (90, 10, 40));
        let s = mulligan_settlement(100, -250, 100, 10).unwrap();
        assert_eq!((s.payout, s.fee_charged, s.refund), (0, 0, 100));
        let s = mulligan_settlement(100, -150, 100, 10).unwrap();
        assert_eq!((s.payout, s.fee_charged, s.refund), (40, 10, 100));
        let s = mulligan_settlement(100, 30, 100, 10).unwrap();
        assert_eq!((s.payout, s.fee_charged, s.refund), (120, 10, 0));
    }

    #[test]
    fn liquidation_condition() {
        // size 1000, maintenance 50 bps -> 5. equity = 100 + pnl - 1.
        assert!(!is_liquidatable(100, -93, 1, 1_000, 50).unwrap());
        assert!(is_liquidatable(100, -94, 1, 1_000, 50).unwrap());
        assert!(is_liquidatable(100, -200, 1, 1_000, 50).unwrap());
    }
}
