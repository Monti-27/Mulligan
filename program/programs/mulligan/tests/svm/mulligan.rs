use solana_signer::Signer;
use mulligan::errors::MulliganError;
use mulligan::math::pricing::fee;
use mulligan::PositionStatus;

use crate::env::{expect_ok, expect_mulligan_error, params, Env, OpenReq, E8, SOL_PRICE, USDC};

/// Opens 100 USDC at 10x long with the 10-minute mulligan, then mulligans at `exit_price`.
fn mulligan_at(exit_price: i64) -> Option<(Env, mulligan::Position, u64)> {
    let mut env = Env::new()?;
    let trader = env.new_trader(1_000 * USDC);
    let owner = trader.pubkey();
    let nonce = env.open_filled(&trader, OpenReq::long_with_mulligan(), SOL_PRICE);
    let before = env.token_balance(&env.usdc_ata(&owner));

    env.advance(60);
    expect_ok(env.request_mulligan(&trader, nonce));
    assert_eq!(env.position(&owner, nonce).status, PositionStatus::PendingMulligan);
    env.advance(1);
    let t = env.now();
    env.set_price(exit_price, 0, -8, t);
    expect_ok(env.execute_mulligan(&owner, nonce));
    env.assert_invariant();
    let paid = env.token_balance(&env.usdc_ata(&owner)) - before;
    let position = env.position(&owner, nonce);
    Some((env, position, paid))
}

#[test]
fn mulligan_refunds_the_loss() {
    // -6.67% on $1,000: loss $66.67 is fully refunded; only the close fee is paid.
    let Some((env, p, paid)) = mulligan_at(140 * E8 as i64) else { return };
    let close_fee = fee(p.size_usd, params::CLOSE_FEE_BPS).unwrap();
    assert_eq!(p.status, PositionStatus::Mulliganed);
    assert_eq!(p.pnl, -66_666_667);
    assert_eq!(p.refund, 66_666_667);
    assert_eq!(paid, p.collateral - close_fee);
    let user = env.user_state(&p.owner);
    assert_eq!((user.mulligans, user.total_refunded), (1, 66_666_667));
    assert_eq!(env.pool_state().refunds_paid, 66_666_667);
    assert_eq!(env.pool_state().reserved, 0);
    assert_eq!(env.market_state().long_oi, 0);
}

#[test]
fn mulligan_refund_is_capped_at_collateral() {
    // -15% on $1,000: loss $150, refund capped at the $100 collateral.
    let Some((_env, p, paid)) = mulligan_at(127_50 * E8 as i64 / 100) else { return };
    let close_fee = fee(p.size_usd, params::CLOSE_FEE_BPS).unwrap();
    assert_eq!(p.pnl, -150_000_000);
    assert_eq!(p.refund, p.collateral);
    assert_eq!(paid, p.collateral + p.collateral - 150_000_000 - close_fee);
}

#[test]
fn mulligan_after_window_is_rejected() {
    let Some(mut env) = Env::new() else { return };
    let trader = env.new_trader(1_000 * USDC);
    let nonce = env.open_filled(&trader, OpenReq::long_with_mulligan(), SOL_PRICE);
    let p = env.position(&trader.pubkey(), nonce);
    let t = p.mulligan_until + 1;
    env.set_time(t);
    expect_mulligan_error(env.request_mulligan(&trader, nonce), MulliganError::MulliganWindowClosed);
}

#[test]
fn mulligan_without_purchase_is_rejected() {
    let Some(mut env) = Env::new() else { return };
    let trader = env.new_trader(1_000 * USDC);
    let nonce = env.open_filled(&trader, OpenReq::long_plain(), SOL_PRICE);
    expect_mulligan_error(env.request_mulligan(&trader, nonce), MulliganError::MulliganWindowClosed);
}
