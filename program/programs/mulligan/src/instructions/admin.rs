//! `initialize` and `update_config`.

use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount};

use crate::constants::{CONFIG_SEED, LP_MINT_SEED, POOL_SEED, TOKEN_DECIMALS, VAULT_SEED};
use crate::errors::MulliganError;
use crate::state::{Config, Pool};

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug)]
pub struct InitializeArgs {
    pub executor: Pubkey,
    pub rent_payer: Pubkey,
    pub open_fee_bps: u16,
    pub close_fee_bps: u16,
    pub protocol_share_bps: u16,
    pub mulligan_markup_bps: u32,
    pub max_price_age_s: u32,
    pub max_fill_delay_s: u32,
    pub cancel_after_s: u32,
    pub max_conf_bps: u16,
    pub faucet_amount: u64,
    pub faucet_cooldown_s: u32,
    pub max_utilization_bps: u16,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, Default)]
pub struct UpdateConfigArgs {
    pub executor: Option<Pubkey>,
    pub rent_payer: Option<Pubkey>,
    pub open_fee_bps: Option<u16>,
    pub close_fee_bps: Option<u16>,
    pub protocol_share_bps: Option<u16>,
    pub mulligan_markup_bps: Option<u32>,
    pub max_price_age_s: Option<u32>,
    pub max_fill_delay_s: Option<u32>,
    pub cancel_after_s: Option<u32>,
    pub max_conf_bps: Option<u16>,
    pub faucet_amount: Option<u64>,
    pub faucet_cooldown_s: Option<u32>,
    pub max_utilization_bps: Option<u16>,
    pub paused: Option<bool>,
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(
        init,
        payer = admin,
        space = 8 + Config::INIT_SPACE,
        seeds = [CONFIG_SEED],
        bump
    )]
    pub config: Box<Account<'info, Config>>,
    #[account(
        init,
        payer = admin,
        space = 8 + Pool::INIT_SPACE,
        seeds = [POOL_SEED],
        bump
    )]
    pub pool: Box<Account<'info, Pool>>,
    #[account(constraint = usdc_mint.decimals == TOKEN_DECIMALS @ MulliganError::InvalidParams)]
    pub usdc_mint: Box<Account<'info, Mint>>,
    #[account(
        init,
        payer = admin,
        seeds = [VAULT_SEED],
        bump,
        token::mint = usdc_mint,
        token::authority = pool
    )]
    pub vault: Box<Account<'info, TokenAccount>>,
    #[account(
        init,
        payer = admin,
        seeds = [LP_MINT_SEED],
        bump,
        mint::decimals = TOKEN_DECIMALS,
        mint::authority = pool
    )]
    pub lp_mint: Box<Account<'info, Mint>>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UpdateConfig<'info> {
    pub admin: Signer<'info>,
    #[account(
        mut,
        seeds = [CONFIG_SEED],
        bump = config.bump,
        has_one = admin @ MulliganError::Unauthorized
    )]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, seeds = [POOL_SEED], bump = pool.bump)]
    pub pool: Box<Account<'info, Pool>>,
}

fn bps_ok(v: u16) -> bool {
    v <= 10_000
}

/// Shared validation for a full parameter set.
fn validate(config: &Config, max_utilization_bps: u16) -> Result<()> {
    require!(
        bps_ok(config.open_fee_bps)
            && bps_ok(config.close_fee_bps)
            && bps_ok(config.protocol_share_bps)
            && bps_ok(config.max_conf_bps)
            && config.max_conf_bps > 0
            && max_utilization_bps > 0
            && bps_ok(max_utilization_bps)
            && config.max_price_age_s > 0
            && config.max_fill_delay_s > 0
            && config.cancel_after_s > 0,
        MulliganError::InvalidParams
    );
    Ok(())
}

pub fn handle_initialize(ctx: Context<Initialize>, args: InitializeArgs) -> Result<()> {
    let accounts = ctx.accounts;
    let config = &mut accounts.config;
    config.admin = accounts.admin.key();
    config.executor = args.executor;
    config.rent_payer = args.rent_payer;
    config.usdc_mint = accounts.usdc_mint.key();
    config.open_fee_bps = args.open_fee_bps;
    config.close_fee_bps = args.close_fee_bps;
    config.protocol_share_bps = args.protocol_share_bps;
    config.mulligan_markup_bps = args.mulligan_markup_bps;
    config.max_price_age_s = args.max_price_age_s;
    config.max_fill_delay_s = args.max_fill_delay_s;
    config.cancel_after_s = args.cancel_after_s;
    config.max_conf_bps = args.max_conf_bps;
    config.faucet_amount = args.faucet_amount;
    config.faucet_cooldown_s = args.faucet_cooldown_s;
    config.paused = false;
    config.bump = ctx.bumps.config;
    validate(config, args.max_utilization_bps)?;

    let pool = &mut accounts.pool;
    pool.vault = accounts.vault.key();
    pool.lp_mint = accounts.lp_mint.key();
    pool.max_utilization_bps = args.max_utilization_bps;
    pool.bump = ctx.bumps.pool;
    pool.vault_bump = ctx.bumps.vault;
    pool.lp_mint_bump = ctx.bumps.lp_mint;
    Ok(())
}

pub fn handle_update_config(ctx: Context<UpdateConfig>, args: UpdateConfigArgs) -> Result<()> {
    let config = &mut ctx.accounts.config;
    let pool = &mut ctx.accounts.pool;
    if let Some(v) = args.executor {
        config.executor = v;
    }
    if let Some(v) = args.rent_payer {
        config.rent_payer = v;
    }
    if let Some(v) = args.open_fee_bps {
        config.open_fee_bps = v;
    }
    if let Some(v) = args.close_fee_bps {
        config.close_fee_bps = v;
    }
    if let Some(v) = args.protocol_share_bps {
        config.protocol_share_bps = v;
    }
    if let Some(v) = args.mulligan_markup_bps {
        config.mulligan_markup_bps = v;
    }
    if let Some(v) = args.max_price_age_s {
        config.max_price_age_s = v;
    }
    if let Some(v) = args.max_fill_delay_s {
        config.max_fill_delay_s = v;
    }
    if let Some(v) = args.cancel_after_s {
        config.cancel_after_s = v;
    }
    if let Some(v) = args.max_conf_bps {
        config.max_conf_bps = v;
    }
    if let Some(v) = args.faucet_amount {
        config.faucet_amount = v;
    }
    if let Some(v) = args.faucet_cooldown_s {
        config.faucet_cooldown_s = v;
    }
    if let Some(v) = args.max_utilization_bps {
        pool.max_utilization_bps = v;
    }
    if let Some(v) = args.paused {
        config.paused = v;
    }
    validate(config, pool.max_utilization_bps)
}
