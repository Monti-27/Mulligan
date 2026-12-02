//! Helpers shared by instruction handlers: oracle reads, vault transfers, settlement.

use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};
use pyth_solana_receiver_sdk::error::GetPriceError;
use pyth_solana_receiver_sdk::price_update::PriceUpdateV2;

use crate::constants::POOL_SEED;
use crate::errors::MulliganError;
use crate::math::fixed::sub_u64;
use crate::math::pnl::{capped_pnl, close_settlement, mulligan_settlement, Settlement};
use crate::math::price::{confidence_ok, normalize_conf_e8, normalize_price_e8};
use crate::math::pricing::fee;
use crate::state::{Config, Market, PendingKind, Pool, Position, PositionStatus};

/// A validated oracle price.
#[derive(Clone, Copy, Debug)]
pub struct OraclePrice {
    pub price_e8: u64,
    pub publish_time: i64,
}

fn map_price_error(err: GetPriceError) -> Error {
    match err {
        GetPriceError::PriceTooOld => error!(MulliganError::StalePrice),
        _ => error!(MulliganError::InvalidFeed),
    }
}

fn checked_price(
    update: &PriceUpdateV2,
    clock: &Clock,
    config: &Config,
    market: &Market,
    window: impl FnOnce(i64) -> Result<()>,
) -> Result<OraclePrice> {
    let price = update
        .get_price_no_older_than(clock, config.max_price_age_s as u64, &market.feed_id)
        .map_err(map_price_error)?;
    window(price.publish_time)?;
    let price_e8 = normalize_price_e8(price.price, price.exponent)?;
    let conf_e8 = normalize_conf_e8(price.conf, price.exponent)?;
    require!(
        confidence_ok(conf_e8, price_e8, config.max_conf_bps)?,
        MulliganError::ConfidenceTooWide
    );
    Ok(OraclePrice {
        price_e8,
        publish_time: price.publish_time,
    })
}

/// Price for `execute_*`: Full verification, age, `requested_at < publish <= requested_at + delay`, confidence.
pub fn fill_price(
    update: &PriceUpdateV2,
    clock: &Clock,
    config: &Config,
    market: &Market,
    requested_at: i64,
) -> Result<OraclePrice> {
    let deadline = requested_at
        .checked_add(config.max_fill_delay_s as i64)
        .ok_or_else(|| error!(MulliganError::MathOverflow))?;
    checked_price(update, clock, config, market, |publish_time| {
        require!(publish_time > requested_at, MulliganError::PriceBeforeRequest);
        require!(publish_time <= deadline, MulliganError::FillTooLate);
        Ok(())
    })
}

/// Price for `liquidate`: Full verification, age, not older than the fill, confidence.
pub fn mark_price(
    update: &PriceUpdateV2,
    clock: &Clock,
    config: &Config,
    market: &Market,
    opened_at: i64,
) -> Result<OraclePrice> {
    checked_price(update, clock, config, market, |publish_time| {
        require!(publish_time >= opened_at, MulliganError::PriceBeforeRequest);
        Ok(())
    })
}

/// Transfers `amount` out of the vault, signed by the pool PDA. No-op for zero.
pub fn transfer_from_vault<'info>(
    token_program: &Program<'info, Token>,
    vault: &Account<'info, TokenAccount>,
    to: &Account<'info, TokenAccount>,
    pool: &Account<'info, Pool>,
    amount: u64,
) -> Result<()> {
    if amount == 0 {
        return Ok(());
    }
    let bump = [pool.bump];
    let seeds: &[&[u8]] = &[POOL_SEED, &bump];
    token::transfer(
        CpiContext::new_with_signer(
            token_program.key(),
            Transfer {
                from: vault.to_account_info(),
                to: to.to_account_info(),
                authority: pool.to_account_info(),
            },
            &[seeds],
        ),
        amount,
    )
}

/// Transfers `amount` from a user's token account, signed by the user.
pub fn transfer_from_user<'info>(
    token_program: &Program<'info, Token>,
    from: &Account<'info, TokenAccount>,
    to: &Account<'info, TokenAccount>,
    authority: &Signer<'info>,
    amount: u64,
) -> Result<()> {
    token::transfer(
        CpiContext::new(
            token_program.key(),
            Transfer {
                from: from.to_account_info(),
                to: to.to_account_info(),
                authority: authority.to_account_info(),
            },
        ),
        amount,
    )
}

/// Result of settling a live position.
#[derive(Clone, Copy, Debug)]
pub struct Settled {
    pub pnl: i64,
    pub settlement: Settlement,
}

/// Pnl and close fee of a live position at `exit_price`.
pub fn pnl_and_close_fee(
    position: &Position,
    market: &Market,
    config: &Config,
    exit_price: u64,
) -> Result<(i64, u64)> {
    let pnl = capped_pnl(
        position.side,
        position.size_usd,
        position.entry_price,
        exit_price,
        market.max_profit_bps,
    )?;
    Ok((pnl, fee(position.size_usd, config.close_fee_bps)?))
}

/// How a live position is being settled.
#[derive(Clone, Copy, Debug)]
pub struct SettleParams {
    pub exit_price: u64,
    pub with_mulligan: bool,
    pub status: PositionStatus,
    pub now: i64,
}

/// Settles a live position; the caller transfers `settlement.payout` to the owner.
pub fn settle_position(
    position: &mut Position,
    market: &mut Market,
    pool: &mut Pool,
    config: &Config,
    params: SettleParams,
) -> Result<Settled> {
    let (pnl, close_fee) = pnl_and_close_fee(position, market, config, params.exit_price)?;
    let settlement = if params.with_mulligan {
        mulligan_settlement(position.collateral, pnl, position.mulligan_cap, close_fee)?
    } else {
        close_settlement(position.collateral, pnl, close_fee)?
    };
    pool.settle(
        position.collateral,
        position.reserved,
        settlement.payout,
        settlement.fee_charged,
        settlement.refund,
        config.protocol_share_bps,
    )?;
    let long = position.is_long();
    market.set_side_oi(long, sub_u64(market.side_oi(long), position.size_usd)?);

    position.status = params.status;
    position.pending = PendingKind::None;
    position.exit_price = params.exit_price;
    position.pnl = pnl;
    position.refund = settlement.refund;
    position.fees_paid = position
        .fees_paid
        .checked_add(settlement.fee_charged)
        .ok_or_else(|| error!(MulliganError::MathOverflow))?;
    position.closed_at = params.now;
    Ok(Settled { pnl, settlement })
}
