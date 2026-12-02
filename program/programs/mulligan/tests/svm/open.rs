use pyth_solana_receiver_sdk::price_update::VerificationLevel;
use solana_signer::Signer;
use mulligan::errors::MulliganError;
use mulligan::math::pricing::{fee, max_premium, premium, protocol_split, size_usd};
use mulligan::{PendingKind, PositionStatus, Side};

use crate::env::{expect_ok, expect_mulligan_error, params, Env, OpenReq, E8, SOL_PRICE, USDC};

#[test]
fn happy_open_with_mulligan() {
    let Some(mut env) = Env::new() else { return };
    let trader = env.new_trader(1_000 * USDC);
    let owner = trader.pubkey();
    let req = OpenReq::long_with_mulligan();
    let size = size_usd(req.collateral, req.leverage_x10).unwrap();
    let open_fee = fee(size, params::OPEN_FEE_BPS).unwrap();
    let max_prem = max_premium(
        size,
        params::SIGMA_DAILY_BPS,
        params::SIGMA_MAX_STEP_BPS,
        params::WINDOWS[0].1,
        params::MULLIGAN_MARKUP_BPS,
    )
    .unwrap();

    expect_ok(env.request_open(&trader, req));
    let p = env.position(&owner, 0);
    assert_eq!(p.status, PositionStatus::PendingOpen);
    assert_eq!(p.pending, PendingKind::Open);
    assert_eq!(p.escrow, req.collateral + open_fee + max_prem);
    assert_eq!(env.pool_state().escrow, p.escrow);
    assert_eq!(env.user_state(&owner).next_nonce, 1);
    env.assert_invariant();

    env.advance(2);
    let t = env.now();
    env.set_price(SOL_PRICE, 0, -8, t);
    expect_ok(env.execute_open(&owner, 0));

    let prem = premium(size, params::SIGMA_DAILY_BPS, params::WINDOWS[0].1, params::MULLIGAN_MARKUP_BPS).unwrap();
    assert_eq!(prem, 1_980_741);
    let p = env.position(&owner, 0);
    assert_eq!(p.status, PositionStatus::Open);
    assert_eq!(p.pending, PendingKind::None);
    assert_eq!(p.entry_price, SOL_PRICE as u64);
    assert_eq!(p.size_usd, size);
    assert_eq!(p.mulligan_premium, prem);
    assert_eq!(p.mulligan_cap, req.collateral);
    assert_eq!(p.mulligan_until, t + params::WINDOWS[0].0 as i64);
    assert_eq!(p.reserved, size + req.collateral);
    assert_eq!(p.escrow, 0);
    assert_eq!(p.fees_paid, open_fee);
    assert_eq!(
        env.token_balance(&env.usdc_ata(&owner)),
        1_000 * USDC - req.collateral - open_fee - prem
    );

    let pool = env.pool_state();
    let (fee_protocol, fee_lp) = protocol_split(open_fee, params::PROTOCOL_SHARE_BPS).unwrap();
    let (prem_protocol, prem_lp) = protocol_split(prem, params::PROTOCOL_SHARE_BPS).unwrap();
    assert_eq!(pool.total_assets, params::SEED_LIQUIDITY + fee_lp + prem_lp);
    assert_eq!(pool.protocol_fees, fee_protocol + prem_protocol);
    assert_eq!(pool.collateral_locked, req.collateral);
    assert_eq!(pool.reserved, size + req.collateral);
    assert_eq!(pool.escrow, 0);
    assert_eq!(env.market_state().long_oi, size);
    assert_eq!(env.user_state(&owner).trades, 1);
    env.assert_invariant();
}

#[test]
fn slippage_rejects_and_refunds() {
    let Some(mut env) = Env::new() else { return };
    let trader = env.new_trader(1_000 * USDC);
    let owner = trader.pubkey();
    let req = OpenReq { acceptable_price: 149 * E8, ..OpenReq::long_with_mulligan() };
    expect_ok(env.request_open(&trader, req));
    env.advance(1);
    let t = env.now();
    env.set_price(SOL_PRICE, 0, -8, t);
    expect_ok(env.execute_open(&owner, 0));

    let p = env.position(&owner, 0);
    assert_eq!(p.status, PositionStatus::Rejected);
    assert_eq!(p.reject_reason, 1);
    assert_eq!(p.escrow, 0);
    assert_eq!(env.token_balance(&env.usdc_ata(&owner)), 1_000 * USDC);
    assert_eq!(env.pool_state().escrow, 0);
    assert_eq!(env.pool_state().total_assets, params::SEED_LIQUIDITY);
    env.assert_invariant();
}

#[test]
fn short_slippage_bound_is_a_floor() {
    let Some(mut env) = Env::new() else { return };
    let trader = env.new_trader(1_000 * USDC);
    let req = OpenReq { side: Side::Short, acceptable_price: 151 * E8, ..OpenReq::long_plain() };
    expect_ok(env.request_open(&trader, req));
    env.advance(1);
    let t = env.now();
    env.set_price(SOL_PRICE, 0, -8, t);
    expect_ok(env.execute_open(&trader.pubkey(), 0));
    assert_eq!(env.position(&trader.pubkey(), 0).status, PositionStatus::Rejected);
}

#[test]
fn stale_price_reverts() {
    let Some(mut env) = Env::new() else { return };
    let trader = env.new_trader(1_000 * USDC);
    expect_ok(env.request_open(&trader, OpenReq::long_with_mulligan()));
    let requested_at = env.now();
    env.set_price(SOL_PRICE, 0, -8, requested_at + 5);
    env.advance(5 + params::MAX_PRICE_AGE_S as i64 + 1);
    expect_mulligan_error(env.execute_open(&trader.pubkey(), 0), MulliganError::StalePrice);
    assert_eq!(env.position(&trader.pubkey(), 0).status, PositionStatus::PendingOpen);
}

#[test]
fn price_published_before_request_reverts() {
    let Some(mut env) = Env::new() else { return };
    let trader = env.new_trader(1_000 * USDC);
    expect_ok(env.request_open(&trader, OpenReq::long_with_mulligan()));
    let requested_at = env.now();
    env.set_price(SOL_PRICE, 0, -8, requested_at);
    env.advance(1);
    expect_mulligan_error(env.execute_open(&trader.pubkey(), 0), MulliganError::PriceBeforeRequest);
}

#[test]
fn price_after_fill_deadline_reverts() {
    let Some(mut env) = Env::new() else { return };
    let trader = env.new_trader(1_000 * USDC);
    expect_ok(env.request_open(&trader, OpenReq::long_with_mulligan()));
    let requested_at = env.now();
    env.advance(params::MAX_FILL_DELAY_S as i64 + 1);
    env.set_price(SOL_PRICE, 0, -8, requested_at + params::MAX_FILL_DELAY_S as i64 + 1);
    expect_mulligan_error(env.execute_open(&trader.pubkey(), 0), MulliganError::FillTooLate);
}

#[test]
fn wide_confidence_reverts() {
    let Some(mut env) = Env::new() else { return };
    let trader = env.new_trader(1_000 * USDC);
    expect_ok(env.request_open(&trader, OpenReq::long_with_mulligan()));
    env.advance(1);
    let t = env.now();
    // 50 bps of $150 is $0.75; one unit more is too wide.
    env.set_price(SOL_PRICE, 75_000_001, -8, t);
    expect_mulligan_error(env.execute_open(&trader.pubkey(), 0), MulliganError::ConfidenceTooWide);
}

#[test]
fn partial_verification_is_rejected() {
    let Some(mut env) = Env::new() else { return };
    let trader = env.new_trader(1_000 * USDC);
    expect_ok(env.request_open(&trader, OpenReq::long_with_mulligan()));
    env.advance(1);
    let t = env.now();
    env.set_price_update(SOL_PRICE, 0, -8, t, VerificationLevel::Partial { num_signatures: 5 });
    expect_mulligan_error(env.execute_open(&trader.pubkey(), 0), MulliganError::InvalidFeed);
}

#[test]
fn request_checks_nonce_leverage_and_collateral() {
    let Some(mut env) = Env::new() else { return };
    let trader = env.new_trader(1_000 * USDC);
    let too_high = OpenReq { leverage_x10: params::MAX_LEVERAGE_X10 + 1, ..OpenReq::long_plain() };
    expect_mulligan_error(env.request_open(&trader, too_high), MulliganError::LeverageOutOfRange);
    let too_small = OpenReq { collateral: params::MIN_COLLATERAL - 1, ..OpenReq::long_plain() };
    expect_mulligan_error(env.request_open(&trader, too_small), MulliganError::CollateralTooSmall);
    let too_big = OpenReq { collateral: 600 * USDC, leverage_x10: 200, ..OpenReq::long_plain() };
    expect_mulligan_error(env.request_open(&trader, too_big), MulliganError::PositionTooLarge);
    let disabled = OpenReq { mulligan_window_index: Some(2), ..OpenReq::long_plain() };
    expect_mulligan_error(env.request_open(&trader, disabled), MulliganError::MulliganWindowDisabled);
}
