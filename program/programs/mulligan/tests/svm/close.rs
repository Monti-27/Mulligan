use solana_signer::Signer;
use mulligan::math::pricing::{fee, protocol_split};
use mulligan::{PendingKind, PositionStatus};

use crate::env::{expect_ok, params, Env, OpenReq, E8, SOL_PRICE, USDC};

#[test]
fn close_with_profit_pays_pnl_minus_fee() {
    let Some(mut env) = Env::new() else { return };
    let trader = env.new_trader(1_000 * USDC);
    let owner = trader.pubkey();
    let nonce = env.open_filled(&trader, OpenReq::long_plain(), SOL_PRICE);
    let assets_before = env.pool_state().total_assets;
    let before = env.token_balance(&env.usdc_ata(&owner));

    env.advance(100);
    expect_ok(env.request_close(&trader, nonce, 160 * E8));
    env.advance(1);
    let t = env.now();
    env.set_price(165 * E8 as i64, 0, -8, t);
    expect_ok(env.execute_close(&owner, nonce));

    let p = env.position(&owner, nonce);
    let close_fee = fee(p.size_usd, params::CLOSE_FEE_BPS).unwrap();
    assert_eq!(p.status, PositionStatus::Closed);
    assert_eq!(p.pnl, 100_000_000);
    assert_eq!(p.exit_price, 165 * E8);
    let paid = env.token_balance(&env.usdc_ata(&owner)) - before;
    assert_eq!(paid, p.collateral + 100_000_000 - close_fee);
    let (_, fee_lp) = protocol_split(close_fee, params::PROTOCOL_SHARE_BPS).unwrap();
    assert_eq!(env.pool_state().total_assets, assets_before - 100_000_000 + fee_lp);
    assert_eq!(env.pool_state().reserved, 0);
    env.assert_invariant();
}

#[test]
fn close_slippage_keeps_position_open() {
    let Some(mut env) = Env::new() else { return };
    let trader = env.new_trader(1_000 * USDC);
    let owner = trader.pubkey();
    let nonce = env.open_filled(&trader, OpenReq::long_plain(), SOL_PRICE);
    expect_ok(env.request_close(&trader, nonce, 151 * E8));
    env.advance(1);
    let t = env.now();
    env.set_price(SOL_PRICE, 0, -8, t);
    expect_ok(env.execute_close(&owner, nonce));
    let p = env.position(&owner, nonce);
    assert_eq!(p.status, PositionStatus::Open);
    assert_eq!(p.pending, PendingKind::None);
    assert_eq!(p.reject_reason, 1);
    env.assert_invariant();
}
