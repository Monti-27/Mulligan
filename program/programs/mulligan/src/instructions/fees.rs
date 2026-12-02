//! `withdraw_protocol_fees`: admin takes the protocol share out of the vault.

use anchor_lang::prelude::*;
use anchor_spl::token::{Token, TokenAccount};

use super::shared::transfer_from_vault;
use crate::constants::{CONFIG_SEED, POOL_SEED, VAULT_SEED};
use crate::errors::MulliganError;
use crate::math::fixed::sub_u64;
use crate::state::{Config, Pool};

#[derive(Accounts)]
pub struct WithdrawProtocolFees<'info> {
    pub admin: Signer<'info>,
    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump,
        has_one = admin @ MulliganError::Unauthorized
    )]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, seeds = [POOL_SEED], bump = pool.bump)]
    pub pool: Box<Account<'info, Pool>>,
    #[account(mut, seeds = [VAULT_SEED], bump = pool.vault_bump)]
    pub vault: Box<Account<'info, TokenAccount>>,
    #[account(mut, token::mint = config.usdc_mint)]
    pub destination: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
}

pub fn handle_withdraw_protocol_fees(ctx: Context<WithdrawProtocolFees>, amount: u64) -> Result<()> {
    let a = ctx.accounts;
    require!(amount > 0, MulliganError::InvalidParams);
    require!(
        amount <= a.pool.protocol_fees,
        MulliganError::WithdrawExceedsFree
    );
    a.pool.protocol_fees = sub_u64(a.pool.protocol_fees, amount)?;
    transfer_from_vault(&a.token_program, &a.vault, &a.destination, &a.pool, amount)
}
