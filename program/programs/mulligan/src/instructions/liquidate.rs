//! `liquidate`: permissionless; auto-mulligans inside the mulligan window.

use anchor_lang::prelude::*;
use anchor_spl::token::{Token, TokenAccount};
use pyth_solana_receiver_sdk::price_update::PriceUpdateV2;

use super::shared::{mark_price, pnl_and_close_fee, settle_position, transfer_from_vault, SettleParams};
use super::mulligan::record_mulligan;
use crate::constants::{CONFIG_SEED, POOL_SEED, VAULT_SEED};
use crate::errors::MulliganError;
use crate::events::PositionLiquidated;
use crate::math::pnl::is_liquidatable;
use crate::state::{Config, Market, Pool, Position, PositionStatus, UserAccount};

#[derive(Accounts)]
pub struct Liquidate<'info> {
    pub liquidator: Signer<'info>,
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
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

pub fn handle_liquidate(ctx: Context<Liquidate>) -> Result<()> {
    let a = ctx.accounts;
    require!(a.position.is_live(), MulliganError::InvalidStatus);
    let clock = Clock::get()?;
    let oracle = mark_price(
        &a.price_update,
        &clock,
        &a.config,
        &a.market,
        a.position.opened_at,
    )?;
    let exit = oracle.price_e8;
    let (pnl, close_fee) = pnl_and_close_fee(&a.position, &a.market, &a.config, exit)?;
    require!(
        is_liquidatable(
            a.position.collateral,
            pnl,
            close_fee,
            a.position.size_usd,
            a.market.maintenance_bps
        )?,
        MulliganError::NotLiquidatable
    );

    let auto_mulligan = clock.unix_timestamp <= a.position.mulligan_until;
    let settled = settle_position(
        &mut a.position,
        &mut a.market,
        &mut a.pool,
        &a.config,
        SettleParams {
            exit_price: exit,
            with_mulligan: auto_mulligan,
            status: PositionStatus::Liquidated,
            now: clock.unix_timestamp,
        },
    )?;
    let s = settled.settlement;
    if auto_mulligan {
        record_mulligan(&mut a.user_account, s.refund)?;
    }
    transfer_from_vault(&a.token_program, &a.vault, &a.owner_usdc, &a.pool, s.payout)?;
    emit!(PositionLiquidated {
        position: a.position.key(),
        exit_price: exit,
        pnl: settled.pnl,
        auto_mulligan,
        refund: s.refund,
    });
    Ok(())
}
