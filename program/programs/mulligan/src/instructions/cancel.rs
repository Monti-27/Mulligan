//! `cancel_request`: the owner backs out of a request the executor never filled.

use anchor_lang::prelude::*;
use anchor_spl::token::{Token, TokenAccount};

use super::shared::transfer_from_vault;
use crate::constants::{CONFIG_SEED, POOL_SEED, VAULT_SEED};
use crate::errors::MulliganError;
use crate::events::RequestCancelled;
use crate::state::{Config, PendingKind, Pool, Position, PositionStatus};

#[derive(Accounts)]
pub struct CancelRequest<'info> {
    pub owner: Signer<'info>,
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, seeds = [POOL_SEED], bump = pool.bump)]
    pub pool: Box<Account<'info, Pool>>,
    #[account(mut, seeds = [VAULT_SEED], bump = pool.vault_bump)]
    pub vault: Box<Account<'info, TokenAccount>>,
    #[account(mut, has_one = owner @ MulliganError::Unauthorized)]
    pub position: Box<Account<'info, Position>>,
    #[account(
        mut,
        token::mint = config.usdc_mint,
        token::authority = owner
    )]
    pub owner_usdc: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
}

pub fn handle_cancel_request(ctx: Context<CancelRequest>) -> Result<()> {
    let a = ctx.accounts;
    let pending = a.position.pending;
    let status = a.position.status;
    let valid = matches!(
        (pending, status),
        (PendingKind::Open, PositionStatus::PendingOpen)
            | (PendingKind::Close, PositionStatus::PendingClose)
            | (PendingKind::Mulligan, PositionStatus::PendingMulligan)
    );
    require!(valid, MulliganError::InvalidStatus);
    let now = Clock::get()?.unix_timestamp;
    let cancel_at = a
        .position
        .requested_at
        .checked_add(a.config.cancel_after_s as i64)
        .ok_or_else(|| error!(MulliganError::MathOverflow))?;
    require!(now > cancel_at, MulliganError::CancelTooEarly);

    if pending == PendingKind::Open {
        let escrow = a.position.escrow;
        a.pool.release_escrow(escrow)?;
        transfer_from_vault(&a.token_program, &a.vault, &a.owner_usdc, &a.pool, escrow)?;
        let position = &mut a.position;
        position.status = PositionStatus::Cancelled;
        position.escrow = 0;
        position.closed_at = now;
    } else {
        a.position.status = PositionStatus::Open;
    }
    a.position.pending = PendingKind::None;
    emit!(RequestCancelled {
        position: a.position.key(),
    });
    Ok(())
}
