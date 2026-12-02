//! `close_settled`: reclaims a settled position's rent to `config.rent_payer`.

use anchor_lang::prelude::*;

use crate::constants::CONFIG_SEED;
use crate::errors::MulliganError;
use crate::state::{Config, Position};

#[derive(Accounts)]
pub struct CloseSettled<'info> {
    pub closer: Signer<'info>,
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(
        mut,
        close = rent_payer,
        constraint = position.is_settled() @ MulliganError::InvalidStatus
    )]
    pub position: Box<Account<'info, Position>>,
    /// CHECK: rent destination, must equal `config.rent_payer`.
    #[account(mut, address = config.rent_payer @ MulliganError::Unauthorized)]
    pub rent_payer: UncheckedAccount<'info>,
}

pub fn handle_close_settled(_ctx: Context<CloseSettled>) -> Result<()> {
    Ok(())
}
