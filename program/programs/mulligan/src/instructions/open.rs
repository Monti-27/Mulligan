//! `request_open` and `execute_open`.

use anchor_lang::prelude::*;
use anchor_spl::token::{Token, TokenAccount};
use pyth_solana_receiver_sdk::price_update::PriceUpdateV2;

use super::shared::{fill_price, transfer_from_user, transfer_from_vault};
use crate::constants::{CONFIG_SEED, NO_MULLIGAN, POOL_SEED, POSITION_SEED, USER_SEED, VAULT_SEED};
use crate::errors::MulliganError;
use crate::events::{PositionOpened, PositionRejected, PositionRequested};
use crate::math::fixed::add_u64;
use crate::math::pricing::{
    escrow_for, fee, fill_charges, max_premium, oi_ok, premium, reserve, size_usd, utilization_ok,
};
use crate::state::{
    reject_reason, Config, Market, PendingKind, Pool, Position, PositionStatus, Side, UserAccount,
};

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug)]
pub struct RequestOpenArgs {
    pub nonce: u64,
    pub side: Side,
    pub collateral: u64,
    pub leverage_x10: u16,
    pub mulligan_window_index: Option<u8>,
    pub acceptable_price: u64,
}

#[derive(Accounts)]
#[instruction(args: RequestOpenArgs)]
pub struct RequestOpen<'info> {
    pub owner: Signer<'info>,
    #[account(mut, address = config.rent_payer @ MulliganError::Unauthorized)]
    pub rent_payer: Signer<'info>,
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    pub market: Box<Account<'info, Market>>,
    #[account(mut, seeds = [POOL_SEED], bump = pool.bump)]
    pub pool: Box<Account<'info, Pool>>,
    #[account(mut, seeds = [VAULT_SEED], bump = pool.vault_bump)]
    pub vault: Box<Account<'info, TokenAccount>>,
    #[account(
        init_if_needed,
        payer = rent_payer,
        space = 8 + UserAccount::INIT_SPACE,
        seeds = [USER_SEED, owner.key().as_ref()],
        bump
    )]
    pub user_account: Box<Account<'info, UserAccount>>,
    #[account(
        init,
        payer = rent_payer,
        space = 8 + Position::INIT_SPACE,
        seeds = [POSITION_SEED, owner.key().as_ref(), &args.nonce.to_le_bytes()],
        bump
    )]
    pub position: Box<Account<'info, Position>>,
    #[account(
        mut,
        token::mint = config.usdc_mint,
        token::authority = owner
    )]
    pub owner_usdc: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ExecuteOpen<'info> {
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

pub fn handle_request_open(ctx: Context<RequestOpen>, args: RequestOpenArgs) -> Result<()> {
    let a = ctx.accounts;
    let config = &a.config;
    let market = &a.market;
    require!(!config.paused, MulliganError::Paused);

    let user = &mut a.user_account;
    user.ensure_init(a.owner.key(), ctx.bumps.user_account);
    require!(args.nonce == user.next_nonce, MulliganError::InvalidNonce);
    user.next_nonce = add_u64(user.next_nonce, 1)?;

    require!(
        args.leverage_x10 >= market.min_leverage_x10 && args.leverage_x10 <= market.max_leverage_x10,
        MulliganError::LeverageOutOfRange
    );
    require!(
        args.collateral >= market.min_collateral,
        MulliganError::CollateralTooSmall
    );
    let size = size_usd(args.collateral, args.leverage_x10)?;
    require!(size <= market.max_position_usd, MulliganError::PositionTooLarge);

    let open_fee = fee(size, config.open_fee_bps)?;
    let (window_index, max_prem) = match args.mulligan_window_index {
        Some(index) => {
            let window = market.window(index)?;
            let max = max_premium(
                size,
                market.sigma_daily_bps,
                market.sigma_max_step_bps,
                window.sqrt_day_fraction_1e6,
                config.mulligan_markup_bps,
            )?;
            (index, max)
        }
        None => (NO_MULLIGAN, 0),
    };
    let escrow = escrow_for(args.collateral, open_fee, max_prem)?;
    transfer_from_user(&a.token_program, &a.owner_usdc, &a.vault, &a.owner, escrow)?;
    a.pool.escrow = add_u64(a.pool.escrow, escrow)?;

    let now = Clock::get()?.unix_timestamp;
    let position = &mut a.position;
    position.owner = a.owner.key();
    position.market = market.key();
    position.nonce = args.nonce;
    position.side = args.side;
    position.status = PositionStatus::PendingOpen;
    position.collateral = args.collateral;
    position.size_usd = size;
    position.mulligan_window_index = window_index;
    position.pending = PendingKind::Open;
    position.requested_at = now;
    position.acceptable_price = args.acceptable_price;
    position.escrow = escrow;
    position.reject_reason = reject_reason::NONE;
    position.bump = ctx.bumps.position;

    emit!(PositionRequested {
        position: position.key(),
        owner: position.owner,
        kind: PendingKind::Open as u8,
        requested_at: now,
    });
    Ok(())
}

/// First failing business check at fill, as a `reject_reason`.
fn business_reject(
    position: &Position,
    market: &Market,
    pool: &Pool,
    entry: u64,
    reserve_amount: u64,
) -> Result<u8> {
    let slippage_ok = match position.side {
        Side::Long => entry <= position.acceptable_price,
        Side::Short => entry >= position.acceptable_price,
    };
    if !slippage_ok {
        return Ok(reject_reason::SLIPPAGE);
    }
    if position.size_usd > market.max_position_usd {
        return Ok(reject_reason::SIZE);
    }
    let side_oi = market.side_oi(position.is_long());
    if !oi_ok(side_oi, position.size_usd, pool.total_assets, market.max_oi_bps)? {
        return Ok(reject_reason::OI_CAP);
    }
    if !utilization_ok(
        pool.reserved,
        reserve_amount,
        pool.total_assets,
        pool.max_utilization_bps,
    )? {
        return Ok(reject_reason::UTILIZATION);
    }
    Ok(reject_reason::NONE)
}

pub fn handle_execute_open(ctx: Context<ExecuteOpen>) -> Result<()> {
    let a = ctx.accounts;
    require!(
        a.position.status == PositionStatus::PendingOpen && a.position.pending == PendingKind::Open,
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
    let entry = oracle.price_e8;
    let with_mulligan = a.position.mulligan_window_index != NO_MULLIGAN;
    let mulligan_cap = if with_mulligan { a.position.collateral } else { 0 };
    let reserve_amount = reserve(a.position.size_usd, a.market.max_profit_bps, mulligan_cap)?;

    let reason = business_reject(&a.position, &a.market, &a.pool, entry, reserve_amount)?;
    let escrow = a.position.escrow;
    a.pool.release_escrow(escrow)?;
    if reason != reject_reason::NONE {
        transfer_from_vault(&a.token_program, &a.vault, &a.owner_usdc, &a.pool, escrow)?;
        let position = &mut a.position;
        position.status = PositionStatus::Rejected;
        position.pending = PendingKind::None;
        position.reject_reason = reason;
        position.escrow = 0;
        position.closed_at = clock.unix_timestamp;
        emit!(PositionRejected {
            position: position.key(),
            reason,
        });
        return Ok(());
    }

    let config = &a.config;
    let position = &mut a.position;
    let open_fee = fee(position.size_usd, config.open_fee_bps)?;
    let (mulligan_premium, mulligan_until) = if with_mulligan {
        let window = a.market.window_at(position.mulligan_window_index)?;
        let prem = premium(
            position.size_usd,
            a.market.sigma_daily_bps,
            window.sqrt_day_fraction_1e6,
            config.mulligan_markup_bps,
        )?;
        let until = oracle
            .publish_time
            .checked_add(window.seconds as i64)
            .ok_or_else(|| error!(MulliganError::MathOverflow))?;
        (prem, until)
    } else {
        (0, 0)
    };
    let (fee_charged, premium_charged, leftover) =
        fill_charges(escrow, position.collateral, open_fee, mulligan_premium)?;

    let pool = &mut a.pool;
    pool.collateral_locked = add_u64(pool.collateral_locked, position.collateral)?;
    pool.reserved = add_u64(pool.reserved, reserve_amount)?;
    pool.book_fee(fee_charged, config.protocol_share_bps)?;
    pool.book_premium(premium_charged, config.protocol_share_bps)?;
    let long = position.is_long();
    let side_oi = add_u64(a.market.side_oi(long), position.size_usd)?;
    a.market.set_side_oi(long, side_oi);

    position.status = PositionStatus::Open;
    position.pending = PendingKind::None;
    position.entry_price = entry;
    position.opened_at = oracle.publish_time;
    position.mulligan_until = mulligan_until;
    position.mulligan_premium = premium_charged;
    position.mulligan_cap = mulligan_cap;
    position.reserved = reserve_amount;
    position.escrow = 0;
    position.fees_paid = fee_charged;
    a.user_account.trades = a
        .user_account
        .trades
        .checked_add(1)
        .ok_or_else(|| error!(MulliganError::MathOverflow))?;

    // Unused premium room goes back to the trader; it was escrow, never pool assets.
    transfer_from_vault(&a.token_program, &a.vault, &a.owner_usdc, &a.pool, leftover)?;
    emit!(PositionOpened {
        position: a.position.key(),
        owner: a.position.owner,
        market: a.position.market,
        side: a.position.side,
        collateral: a.position.collateral,
        size_usd: a.position.size_usd,
        entry_price: entry,
        mulligan_premium: premium_charged,
        mulligan_until,
    });
    Ok(())
}
