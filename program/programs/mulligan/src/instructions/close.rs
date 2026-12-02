//! `request_close` and `execute_close`.

use anchor_lang::prelude::*;
use anchor_spl::token::{Token, TokenAccount};
use pyth_solana_receiver_sdk::price_update::PriceUpdateV2;

use super::shared::{fill_price, settle_position, transfer_from_vault, SettleParams};
use crate::constants::{CONFIG_SEED, POOL_SEED, VAULT_SEED};
use crate::errors::MulliganError;
use crate::events::{PositionClosed, PositionRejected, PositionRequested};
use crate::state::{reject_reason, Config, Market, PendingKind, Pool, Position, PositionStatus, Side};

#[derive(Accounts)]
pub struct RequestClose<'info> {
    pub owner: Signer<'info>,
    #[account(mut, has_one = owner @ MulliganError::Unauthorized)]
    pub position: Box<Account<'info, Position>>,
}

#[derive(Accounts)]
pub struct ExecuteClose<'info> {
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
        token::mint = config.usdc_mint,
        token::authority = position.owner
    )]
    pub owner_usdc: Box<Account<'info, TokenAccount>>,
    pub price_update: Box<Account<'info, PriceUpdateV2>>,
    pub token_program: Program<'info, Token>,
}

pub fn handle_request_close(ctx: Context<RequestClose>, acceptable_price: u64) -> Result<()> {
    let position = &mut ctx.accounts.position;
    require!(
        position.status == PositionStatus::Open,
        MulliganError::InvalidStatus
    );
    let now = Clock::get()?.unix_timestamp;
    position.status = PositionStatus::PendingClose;
    position.pending = PendingKind::Close;
    position.requested_at = now;
    position.acceptable_price = acceptable_price;
    emit!(PositionRequested {
        position: position.key(),
        owner: position.owner,
        kind: PendingKind::Close as u8,
        requested_at: now,
    });
    Ok(())
}

pub fn handle_execute_close(ctx: Context<ExecuteClose>) -> Result<()> {
    let a = ctx.accounts;
    require!(
        a.position.status == PositionStatus::PendingClose
            && a.position.pending == PendingKind::Close,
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
    let slippage_ok = match a.position.side {
        Side::Long => exit >= a.position.acceptable_price,
        Side::Short => exit <= a.position.acceptable_price,
    };
    if !slippage_ok {
        // Business failure does not revert: the position stays open.
        let position = &mut a.position;
        position.status = PositionStatus::Open;
        position.pending = PendingKind::None;
        position.reject_reason = reject_reason::SLIPPAGE;
        emit!(PositionRejected {
            position: position.key(),
            reason: reject_reason::SLIPPAGE,
        });
        return Ok(());
    }

    let settled = settle_position(
        &mut a.position,
        &mut a.market,
        &mut a.pool,
        &a.config,
        SettleParams {
            exit_price: exit,
            with_mulligan: false,
            status: PositionStatus::Closed,
            now: clock.unix_timestamp,
        },
    )?;
    let payout = settled.settlement.payout;
    transfer_from_vault(&a.token_program, &a.vault, &a.owner_usdc, &a.pool, payout)?;
    emit!(PositionClosed {
        position: a.position.key(),
        exit_price: exit,
        pnl: settled.pnl,
        payout,
    });
    Ok(())
}
