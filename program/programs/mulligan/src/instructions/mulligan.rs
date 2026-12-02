//! `request_mulligan` and `execute_mulligan`.

use anchor_lang::prelude::*;
use anchor_spl::token::{Token, TokenAccount};
use pyth_solana_receiver_sdk::price_update::PriceUpdateV2;

use super::shared::{fill_price, settle_position, transfer_from_vault, SettleParams};
use crate::constants::{CONFIG_SEED, POOL_SEED, VAULT_SEED};
use crate::errors::MulliganError;
use crate::events::{PositionRequested, PositionMulliganed};
use crate::state::{Config, Market, PendingKind, Pool, Position, PositionStatus, UserAccount};

#[derive(Accounts)]
pub struct RequestMulligan<'info> {
    pub owner: Signer<'info>,
    #[account(mut, has_one = owner @ MulliganError::Unauthorized)]
    pub position: Box<Account<'info, Position>>,
}

#[derive(Accounts)]
pub struct ExecuteMulligan<'info> {
    pub executor: Signer<'info>,
    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump,
        has_one = executor @ MulliganError::Unauthorized
    )]
    pub config: Box<Account<'info, Config>>,
    #[account(mut)]
    pub market: Box<Account<'info, Market>>,
    #[account(mut, seeds = [POOL_SEED], bump = pool.bump)]
    pub pool: Box<Account<'info, Pool>>,
    #[account(mut, seeds = [VAULT_SEED], bump = pool.vault_bump)]
    pub vault: Box<Account<'info, TokenAccount>>,
    #[account(mut, has_one = market @ MulliganError::InvalidParams)]
    pub position: Box<Account<'info, Position>>,
    #[account(
        mut,
        constraint = user_account.owner == position.owner @ MulliganError::Unauthorized
    )]
    pub user_account: Box<Account<'info, UserAccount>>,
    #[account(
        mut,
        token::mint = config.usdc_mint,
        token::authority = position.owner
    )]
    pub owner_usdc: Box<Account<'info, TokenAccount>>,
    pub price_update: Box<Account<'info, PriceUpdateV2>>,
    pub token_program: Program<'info, Token>,
}

pub fn handle_request_mulligan(ctx: Context<RequestMulligan>) -> Result<()> {
    let position = &mut ctx.accounts.position;
    require!(
        position.status == PositionStatus::Open,
        MulliganError::InvalidStatus
    );
    let now = Clock::get()?.unix_timestamp;
    require!(now <= position.mulligan_until, MulliganError::MulliganWindowClosed);
    position.status = PositionStatus::PendingMulligan;
    position.pending = PendingKind::Mulligan;
    position.requested_at = now;
    position.acceptable_price = 0;
    emit!(PositionRequested {
        position: position.key(),
        owner: position.owner,
        kind: PendingKind::Mulligan as u8,
        requested_at: now,
    });
    Ok(())
}

/// Bumps the owner's mulligan counters after an mulligan settlement.
pub fn record_mulligan(user: &mut UserAccount, refund: u64) -> Result<()> {
    user.mulligans = user
        .mulligans
        .checked_add(1)
        .ok_or_else(|| error!(MulliganError::MathOverflow))?;
    user.total_refunded = user
        .total_refunded
        .checked_add(refund)
        .ok_or_else(|| error!(MulliganError::MathOverflow))?;
    Ok(())
}

pub fn handle_execute_mulligan(ctx: Context<ExecuteMulligan>) -> Result<()> {
    let a = ctx.accounts;
    require!(
        a.position.status == PositionStatus::PendingMulligan
            && a.position.pending == PendingKind::Mulligan,
        MulliganError::InvalidStatus
    );
    let clock = Clock::get()?;
    let oracle = fill_price(
        &a.price_update,
        &clock,
        &a.config,
        &a.market,
        a.position.requested_at,
    )?;
    let exit = oracle.price_e8;
    let settled = settle_position(
        &mut a.position,
        &mut a.market,
        &mut a.pool,
        &a.config,
        SettleParams {
            exit_price: exit,
            with_mulligan: true,
            status: PositionStatus::Mulliganed,
            now: clock.unix_timestamp,
        },
    )?;
    let s = settled.settlement;
    record_mulligan(&mut a.user_account, s.refund)?;
    transfer_from_vault(&a.token_program, &a.vault, &a.owner_usdc, &a.pool, s.payout)?;
    emit!(PositionMulliganed {
        position: a.position.key(),
        exit_price: exit,
        pnl: settled.pnl,
        refund: s.refund,
        payout: s.payout,
    });
    Ok(())
}
