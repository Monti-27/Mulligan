//! `create_market` and `update_market`.

use anchor_lang::prelude::*;

use crate::constants::{CONFIG_SEED, MARKET_SEED, MAX_SYMBOL_LEN, MAX_MULLIGAN_WINDOWS};
use crate::errors::MulliganError;
use crate::math::pricing::sqrt_day_fraction_1e6;
use crate::state::{build_windows, Config, Market};

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug)]
pub struct MulliganWindowArgs {
    pub seconds: u32,
    pub sqrt_day_fraction_1e6: u32,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug)]
pub struct CreateMarketArgs {
    pub symbol: String,
    pub feed_id: [u8; 32],
    pub sigma_daily_bps: u32,
    pub sigma_floor_bps: u32,
    pub sigma_max_step_bps: u32,
    pub max_oi_bps: u16,
    pub max_position_usd: u64,
    pub min_collateral: u64,
    pub min_leverage_x10: u16,
    pub max_leverage_x10: u16,
    pub maintenance_bps: u16,
    pub max_profit_bps: u16,
    pub mulligan_windows: Vec<MulliganWindowArgs>,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, Default)]
pub struct UpdateMarketArgs {
    pub feed_id: Option<[u8; 32]>,
    pub sigma_daily_bps: Option<u32>,
    pub sigma_floor_bps: Option<u32>,
    pub sigma_max_step_bps: Option<u32>,
    pub max_oi_bps: Option<u16>,
    pub max_position_usd: Option<u64>,
    pub min_collateral: Option<u64>,
    pub min_leverage_x10: Option<u16>,
    pub max_leverage_x10: Option<u16>,
    pub maintenance_bps: Option<u16>,
    pub max_profit_bps: Option<u16>,
    /// Replaces all window slots; slots past the list are disabled.
    pub mulligan_windows: Option<Vec<MulliganWindowArgs>>,
}

#[derive(Accounts)]
#[instruction(args: CreateMarketArgs)]
pub struct CreateMarket<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump,
        has_one = admin @ MulliganError::Unauthorized
    )]
    pub config: Box<Account<'info, Config>>,
    #[account(
        init,
        payer = admin,
        space = 8 + Market::INIT_SPACE,
        seeds = [MARKET_SEED, args.symbol.as_bytes()],
        bump
    )]
    pub market: Box<Account<'info, Market>>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(symbol: String)]
pub struct UpdateMarket<'info> {
    pub admin: Signer<'info>,
    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump,
        has_one = admin @ MulliganError::Unauthorized
    )]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, seeds = [MARKET_SEED, symbol.as_bytes()], bump = market.bump)]
    pub market: Box<Account<'info, Market>>,
}

fn windows_from_args(windows: &[MulliganWindowArgs]) -> Result<[crate::state::MulliganWindow; MAX_MULLIGAN_WINDOWS]> {
    let mut pairs = Vec::with_capacity(windows.len());
    for w in windows {
        require!(w.seconds > 0, MulliganError::InvalidParams);
        require!(
            w.sqrt_day_fraction_1e6 == sqrt_day_fraction_1e6(w.seconds)?,
            MulliganError::InvalidParams
        );
        pairs.push((w.seconds, w.sqrt_day_fraction_1e6));
    }
    build_windows(&pairs)
}

fn validate(m: &Market) -> Result<()> {
    let bps_ok = |v: u16| v > 0 && v <= 10_000;
    require!(
        m.sigma_floor_bps > 0
            && m.sigma_daily_bps >= m.sigma_floor_bps
            && m.sigma_max_step_bps > 0
            && bps_ok(m.max_oi_bps)
            && bps_ok(m.maintenance_bps)
            && m.max_profit_bps > 0
            && m.max_position_usd > 0
            && m.min_collateral > 0
            && m.min_leverage_x10 > 0
            && m.min_leverage_x10 <= m.max_leverage_x10,
        MulliganError::InvalidParams
    );
    Ok(())
}

pub fn handle_create_market(ctx: Context<CreateMarket>, args: CreateMarketArgs) -> Result<()> {
    let symbol = args.symbol.as_bytes();
    require!(
        !symbol.is_empty() && symbol.len() <= MAX_SYMBOL_LEN,
        MulliganError::InvalidParams
    );
    let market = &mut ctx.accounts.market;
    let mut padded = [0u8; MAX_SYMBOL_LEN];
    padded[..symbol.len()].copy_from_slice(symbol);
    market.symbol = padded;
    market.symbol_len = symbol.len() as u8;
    market.feed_id = args.feed_id;
    market.sigma_daily_bps = args.sigma_daily_bps;
    market.sigma_floor_bps = args.sigma_floor_bps;
    market.sigma_max_step_bps = args.sigma_max_step_bps;
    market.sigma_updated_at = Clock::get()?.unix_timestamp;
    market.long_oi = 0;
    market.short_oi = 0;
    market.max_oi_bps = args.max_oi_bps;
    market.max_position_usd = args.max_position_usd;
    market.min_collateral = args.min_collateral;
    market.min_leverage_x10 = args.min_leverage_x10;
    market.max_leverage_x10 = args.max_leverage_x10;
    market.maintenance_bps = args.maintenance_bps;
    market.max_profit_bps = args.max_profit_bps;
    market.mulligan_windows = windows_from_args(&args.mulligan_windows)?;
    market.bump = ctx.bumps.market;
    validate(market)
}

pub fn handle_update_market(
    ctx: Context<UpdateMarket>,
    _symbol: String,
    args: UpdateMarketArgs,
) -> Result<()> {
    let market = &mut ctx.accounts.market;
    if let Some(v) = args.feed_id {
        market.feed_id = v;
    }
    if let Some(v) = args.sigma_daily_bps {
        market.sigma_daily_bps = v;
        market.sigma_updated_at = Clock::get()?.unix_timestamp;
    }
    if let Some(v) = args.sigma_floor_bps {
        market.sigma_floor_bps = v;
    }
    if let Some(v) = args.sigma_max_step_bps {
        market.sigma_max_step_bps = v;
    }
    if let Some(v) = args.max_oi_bps {
        market.max_oi_bps = v;
    }
    if let Some(v) = args.max_position_usd {
        market.max_position_usd = v;
    }
    if let Some(v) = args.min_collateral {
        market.min_collateral = v;
    }
    if let Some(v) = args.min_leverage_x10 {
        market.min_leverage_x10 = v;
    }
    if let Some(v) = args.max_leverage_x10 {
        market.max_leverage_x10 = v;
    }
    if let Some(v) = args.maintenance_bps {
        market.maintenance_bps = v;
    }
    if let Some(v) = args.max_profit_bps {
        market.max_profit_bps = v;
    }
    if let Some(windows) = args.mulligan_windows {
        market.mulligan_windows = windows_from_args(&windows)?;
    }
    validate(market)
}
