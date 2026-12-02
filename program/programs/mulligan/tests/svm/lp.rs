use solana_signer::Signer;
use mulligan::errors::MulliganError;

use crate::env::{expect_ok, expect_mulligan_error, params, Env, OpenReq, SOL_PRICE, USDC};

#[test]
fn seed_deposit_mints_one_share_per_unit() {
    let Some(env) = Env::new() else { return };
    let lp_ata = anchor_spl::associated_token::get_associated_token_address(&env.lp.pubkey(), &env.lp_mint);
    assert_eq!(env.token_balance(&lp_ata), params::SEED_LIQUIDITY);
    assert_eq!(env.pool_state().total_assets, params::SEED_LIQUIDITY);
    env.assert_invariant();
}

#[test]
fn withdraw_blocked_by_utilization() {
    let Some(mut env) = Env::new() else { return };
    let trader = env.new_trader(1_000 * USDC);
    // $10,000 at 20x with mulligan: reserve = size + collateral = $10,500.
    let req = OpenReq { collateral: 500 * USDC, leverage_x10: 200, ..OpenReq::long_with_mulligan() };
    env.open_filled(&trader, req, SOL_PRICE);
    let pool = env.pool_state();
    assert_eq!(pool.reserved, 10_500 * USDC);

    let lp = env.lp.insecure_clone();
    expect_mulligan_error(env.lp_withdraw(&lp, params::SEED_LIQUIDITY), MulliganError::WithdrawExceedsFree);

    // Free = total - reserved / 80%; withdraw half of all shares, which stays well inside.
    let before = env.token_balance(&env.usdc_ata(&lp.pubkey()));
    expect_ok(env.lp_withdraw(&lp, params::SEED_LIQUIDITY / 2));
    let got = env.token_balance(&env.usdc_ata(&lp.pubkey())) - before;
    let shares = (params::SEED_LIQUIDITY / 2) as u128;
    let expected = shares * pool.total_assets as u128 / params::SEED_LIQUIDITY as u128;
    assert_eq!(got as u128, expected);
    env.assert_invariant();
}

#[test]
fn paused_blocks_deposits() {
    let Some(mut env) = Env::new() else { return };
    let mut config = env.config_state();
    config.paused = true;
    let mut data = Vec::new();
    anchor_lang::AccountSerialize::try_serialize(&config, &mut data).unwrap();
    let mut account = env.svm.get_account(&env.config).unwrap();
    account.data = data;
    env.svm.set_account(env.config, account).unwrap();
    let lp = env.lp.insecure_clone();
    env.fund_usdc(&lp.pubkey(), 10 * USDC);
    expect_mulligan_error(env.lp_deposit(&lp, 10 * USDC), MulliganError::Paused);
}
