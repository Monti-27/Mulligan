use solana_signer::Signer;
use mulligan::errors::MulliganError;
use mulligan::math::pricing::fee;
use mulligan::PositionStatus;

use crate::env::{expect_ok, expect_mulligan_error, params, Env, OpenReq, E8, SOL_PRICE, USDC};

/// $135.70: pnl -95.33 on $1,000; equity 4.07 <= maintenance 5.00.
const LIQ_PRICE: i64 = 13_570_000_000;

#[test]
fn liquidation_inside_window_auto_mulligans() {
    let Some(mut env) = Env::new() else { return };
    let trader = env.new_trader(1_000 * USDC);
    let owner = trader.pubkey();
    let nonce = env.open_filled(&trader, OpenReq::long_with_mulligan(), SOL_PRICE);
    let before = env.token_balance(&env.usdc_ata(&owner));
    env.advance(30);
    let t = env.now();
    env.set_price(LIQ_PRICE, 0, -8, t);
    expect_ok(env.liquidate(&owner, nonce));

    let p = env.position(&owner, nonce);
    let close_fee = fee(p.size_usd, params::CLOSE_FEE_BPS).unwrap();
    assert_eq!(p.status, PositionStatus::Liquidated);
    assert_eq!(p.pnl, -95_333_334);
    assert_eq!(p.refund, 95_333_334);
    assert_eq!(env.token_balance(&env.usdc_ata(&owner)) - before, p.collateral - close_fee);
    assert_eq!(env.user_state(&owner).mulligans, 1);
    env.assert_invariant();
}

#[test]
fn plain_liquidation_pays_remaining_equity() {
    let Some(mut env) = Env::new() else { return };
    let trader = env.new_trader(1_000 * USDC);
    let owner = trader.pubkey();
    let nonce = env.open_filled(&trader, OpenReq::long_plain(), SOL_PRICE);
    let before = env.token_balance(&env.usdc_ata(&owner));
    env.advance(30);
    let t = env.now();
    env.set_price(LIQ_PRICE, 0, -8, t);
    expect_ok(env.liquidate(&owner, nonce));

    let p = env.position(&owner, nonce);
    let close_fee = fee(p.size_usd, params::CLOSE_FEE_BPS).unwrap();
    assert_eq!(p.status, PositionStatus::Liquidated);
    assert_eq!(p.refund, 0);
    let equity = (p.collateral as i64 + p.pnl - close_fee as i64) as u64;
    assert_eq!(env.token_balance(&env.usdc_ata(&owner)) - before, equity);
    assert_eq!(env.pool_state().collateral_locked, 0);
    env.assert_invariant();
}

#[test]
fn liquidation_after_window_is_plain() {
    let Some(mut env) = Env::new() else { return };
    let trader = env.new_trader(1_000 * USDC);
    let owner = trader.pubkey();
    let nonce = env.open_filled(&trader, OpenReq::long_with_mulligan(), SOL_PRICE);
    let until = env.position(&owner, nonce).mulligan_until;
    env.set_time(until + 1);
    env.set_price(LIQ_PRICE, 0, -8, until + 1);
    expect_ok(env.liquidate(&owner, nonce));
    assert_eq!(env.position(&owner, nonce).refund, 0);
}

#[test]
fn healthy_position_is_not_liquidatable() {
    let Some(mut env) = Env::new() else { return };
    let trader = env.new_trader(1_000 * USDC);
    let owner = trader.pubkey();
    let nonce = env.open_filled(&trader, OpenReq::long_plain(), SOL_PRICE);
    env.advance(5);
    let t = env.now();
    env.set_price(136 * E8 as i64, 0, -8, t);
    expect_mulligan_error(env.liquidate(&owner, nonce), MulliganError::NotLiquidatable);
}
