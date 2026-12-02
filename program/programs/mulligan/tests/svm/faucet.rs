use solana_signer::Signer;
use mulligan::errors::MulliganError;

use crate::env::{expect_ok, expect_mulligan_error, params, Env};

#[test]
fn faucet_respects_cooldown() {
    let Some(mut env) = Env::with_test_mint() else { return };
    let user = solana_keypair::Keypair::new();
    env.svm.airdrop(&user.pubkey(), 1_000_000_000).unwrap();

    expect_ok(env.faucet(&user));
    assert_eq!(env.token_balance(&env.usdc_ata(&user.pubkey())), params::FAUCET_AMOUNT);
    env.advance(1);
    expect_mulligan_error(env.faucet(&user), MulliganError::FaucetCooldown);
    env.advance(params::FAUCET_COOLDOWN_S as i64 - 2);
    expect_mulligan_error(env.faucet(&user), MulliganError::FaucetCooldown);
    env.advance(1);
    expect_ok(env.faucet(&user));
    assert_eq!(env.token_balance(&env.usdc_ata(&user.pubkey())), 2 * params::FAUCET_AMOUNT);
}
