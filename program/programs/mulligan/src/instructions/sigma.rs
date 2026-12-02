//! `set_sigma`: the executor moves a market's daily sigma by at most one step.

use anchor_lang::prelude::*;

use crate::constants::CONFIG_SEED;
use crate::errors::MulliganError;
use crate::events::SigmaUpdated;
use crate::math::pricing::sigma_step_ok;
use crate::state::{Config, Market};

#[derive(Accounts)]
pub struct SetSigma<'info> {
    pub executor: Signer<'info>,
    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump,
        has_one = executor @ MulliganError::Unauthorized
    )]
    pub config: Box<Account<'info, Config>>,
    #[account(mut)]
    pub market: Box<Account<'info, Market>>,
}

pub fn handle_set_sigma(ctx: Context<SetSigma>, sigma_daily_bps: u32) -> Result<()> {
    let market = &mut ctx.accounts.market;
    require!(
        sigma_daily_bps >= market.sigma_floor_bps,
        MulliganError::SigmaBelowFloor
    );
    require!(
        sigma_step_ok(
            market.sigma_daily_bps,
            sigma_daily_bps,
            market.sigma_max_step_bps
        )?,
        MulliganError::SigmaStepTooLarge
    );
    market.sigma_daily_bps = sigma_daily_bps;
    market.sigma_updated_at = Clock::get()?.unix_timestamp;
    emit!(SigmaUpdated {
        market: market.key(),
        sigma_daily_bps,
    });
    Ok(())
}
