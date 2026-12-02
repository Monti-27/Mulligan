use mulligan::errors::MulliganError;

use crate::env::{expect_ok, expect_mulligan_error, params, Env};

#[test]
fn sigma_moves_at_most_one_step() {
    let Some(mut env) = Env::new() else { return };
    // 331 * 25% = 82.75 -> step 83.
    expect_mulligan_error(env.set_sigma(params::SIGMA_DAILY_BPS + 84), MulliganError::SigmaStepTooLarge);
    expect_ok(env.set_sigma(params::SIGMA_DAILY_BPS + 83));
    assert_eq!(env.market_state().sigma_daily_bps, 414);
    // 414 -> step 104 down to 310.
    expect_mulligan_error(env.set_sigma(309), MulliganError::SigmaStepTooLarge);
    expect_ok(env.set_sigma(310));
}

#[test]
fn sigma_cannot_go_below_floor() {
    let Some(mut env) = Env::new() else { return };
    expect_mulligan_error(env.set_sigma(params::SIGMA_FLOOR_BPS - 1), MulliganError::SigmaBelowFloor);
    expect_ok(env.set_sigma(params::SIGMA_FLOOR_BPS));
}
