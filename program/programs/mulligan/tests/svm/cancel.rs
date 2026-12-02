use solana_signer::Signer;
use mulligan::errors::MulliganError;
use mulligan::{PendingKind, PositionStatus};

use crate::env::{expect_ok, expect_mulligan_error, params, position_pda, Env, OpenReq, SOL_PRICE, USDC};

#[test]
fn cancel_open_after_timeout_refunds_escrow() {
    let Some(mut env) = Env::new() else { return };
    let trader = env.new_trader(1_000 * USDC);
    let owner = trader.pubkey();
    expect_ok(env.request_open(&trader, OpenReq::long_with_mulligan()));
    expect_mulligan_error(env.cancel_request(&trader, 0), MulliganError::CancelTooEarly);
    env.advance(params::CANCEL_AFTER_S as i64);
    expect_mulligan_error(env.cancel_request(&trader, 0), MulliganError::CancelTooEarly);
    env.advance(1);
    expect_ok(env.cancel_request(&trader, 0));

    let p = env.position(&owner, 0);
    assert_eq!(p.status, PositionStatus::Cancelled);
    assert_eq!(p.pending, PendingKind::None);
    assert_eq!(env.token_balance(&env.usdc_ata(&owner)), 1_000 * USDC);
    assert_eq!(env.pool_state().escrow, 0);
    env.assert_invariant();

    // Settled positions return rent to the rent payer.
    let rent_before = env.svm.get_balance(&env.rent_payer.pubkey()).unwrap();
    expect_ok(env.close_settled(&owner, 0));
    let closed = env.svm.get_account(&position_pda(&owner, 0));
    assert!(closed.is_none_or(|a| a.lamports == 0));
    assert!(env.svm.get_balance(&env.rent_payer.pubkey()).unwrap() > rent_before);
}

#[test]
fn cancel_close_returns_to_open() {
    let Some(mut env) = Env::new() else { return };
    let trader = env.new_trader(1_000 * USDC);
    let owner = trader.pubkey();
    let nonce = env.open_filled(&trader, OpenReq::long_plain(), SOL_PRICE);
    expect_ok(env.request_close(&trader, nonce, 0));
    env.advance(params::CANCEL_AFTER_S as i64 + 1);
    expect_ok(env.cancel_request(&trader, nonce));
    let p = env.position(&owner, nonce);
    assert_eq!(p.status, PositionStatus::Open);
    assert_eq!(p.pending, PendingKind::None);
    env.assert_invariant();
}

#[test]
fn cancel_needs_a_pending_request() {
    let Some(mut env) = Env::new() else { return };
    let trader = env.new_trader(1_000 * USDC);
    let nonce = env.open_filled(&trader, OpenReq::long_plain(), SOL_PRICE);
    env.advance(params::CANCEL_AFTER_S as i64 + 1);
    expect_mulligan_error(env.cancel_request(&trader, nonce), MulliganError::InvalidStatus);
}
