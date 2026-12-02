//! `lp_deposit` and `lp_withdraw`.

use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{self, Burn, Mint, MintTo, Token, TokenAccount};

use super::shared::{transfer_from_user, transfer_from_vault};
use crate::constants::{CONFIG_SEED, LP_MINT_SEED, POOL_SEED, VAULT_SEED};
use crate::errors::MulliganError;
use crate::events::{LpDeposited, LpWithdrawn};
use crate::math::fixed::{add_u64, sub_u64};
use crate::math::pricing::{lp_amount_for_withdraw, lp_shares_for_deposit, withdraw_keeps_utilization};
use crate::state::{Config, Pool};

#[derive(Accounts)]
pub struct LpDeposit<'info> {
    pub owner: Signer<'info>,
    #[account(mut, address = config.rent_payer @ MulliganError::Unauthorized)]
    pub rent_payer: Signer<'info>,
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, seeds = [POOL_SEED], bump = pool.bump)]
    pub pool: Box<Account<'info, Pool>>,
    #[account(mut, seeds = [VAULT_SEED], bump = pool.vault_bump)]
    pub vault: Box<Account<'info, TokenAccount>>,
    #[account(mut, seeds = [LP_MINT_SEED], bump = pool.lp_mint_bump)]
    pub lp_mint: Box<Account<'info, Mint>>,
    #[account(
        mut,
        token::mint = config.usdc_mint,
        token::authority = owner
    )]
    pub owner_usdc: Box<Account<'info, TokenAccount>>,
    #[account(
        init_if_needed,
        payer = rent_payer,
        associated_token::mint = lp_mint,
        associated_token::authority = owner
    )]
    pub owner_lp: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct LpWithdraw<'info> {
    pub owner: Signer<'info>,
    #[account(mut, address = config.rent_payer @ MulliganError::Unauthorized)]
    pub rent_payer: Signer<'info>,
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(mut, seeds = [POOL_SEED], bump = pool.bump)]
    pub pool: Box<Account<'info, Pool>>,
    #[account(mut, seeds = [VAULT_SEED], bump = pool.vault_bump)]
    pub vault: Box<Account<'info, TokenAccount>>,
    #[account(mut, seeds = [LP_MINT_SEED], bump = pool.lp_mint_bump)]
    pub lp_mint: Box<Account<'info, Mint>>,
    #[account(address = config.usdc_mint @ MulliganError::InvalidParams)]
    pub usdc_mint: Box<Account<'info, Mint>>,
    #[account(
        init_if_needed,
        payer = rent_payer,
        associated_token::mint = usdc_mint,
        associated_token::authority = owner
    )]
    pub owner_usdc: Box<Account<'info, TokenAccount>>,
    #[account(
        mut,
        token::mint = lp_mint,
        token::authority = owner
    )]
    pub owner_lp: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

fn pool_seeds(bump: &[u8; 1]) -> [&[u8]; 2] {
    [POOL_SEED, bump]
}

pub fn handle_lp_deposit(ctx: Context<LpDeposit>, amount: u64) -> Result<()> {
    let a = ctx.accounts;
    require!(!a.config.paused, MulliganError::Paused);
    require!(amount > 0, MulliganError::InvalidParams);
    let shares = lp_shares_for_deposit(amount, a.lp_mint.supply, a.pool.total_assets)?;
    require!(shares > 0, MulliganError::InvalidParams);

    transfer_from_user(&a.token_program, &a.owner_usdc, &a.vault, &a.owner, amount)?;
    let bump = [a.pool.bump];
    let seeds = pool_seeds(&bump);
    token::mint_to(
        CpiContext::new_with_signer(
            a.token_program.key(),
            MintTo {
                mint: a.lp_mint.to_account_info(),
                to: a.owner_lp.to_account_info(),
                authority: a.pool.to_account_info(),
            },
            &[&seeds],
        ),
        shares,
    )?;
    a.pool.total_assets = add_u64(a.pool.total_assets, amount)?;
    emit!(LpDeposited {
        owner: a.owner.key(),
        amount,
        shares,
    });
    Ok(())
}

pub fn handle_lp_withdraw(ctx: Context<LpWithdraw>, shares: u64) -> Result<()> {
    let a = ctx.accounts;
    require!(shares > 0, MulliganError::InvalidParams);
    let pool = &a.pool;
    let amount = lp_amount_for_withdraw(shares, a.lp_mint.supply, pool.total_assets)?;
    require!(
        withdraw_keeps_utilization(
            pool.total_assets,
            amount,
            pool.reserved,
            pool.max_utilization_bps
        )?,
        MulliganError::WithdrawExceedsFree
    );

    token::burn(
        CpiContext::new(
            a.token_program.key(),
            Burn {
                mint: a.lp_mint.to_account_info(),
                from: a.owner_lp.to_account_info(),
                authority: a.owner.to_account_info(),
            },
        ),
        shares,
    )?;
    transfer_from_vault(&a.token_program, &a.vault, &a.owner_usdc, &a.pool, amount)?;
    a.pool.total_assets = sub_u64(a.pool.total_assets, amount)?;
    emit!(LpWithdrawn {
        owner: a.owner.key(),
        shares,
        amount,
    });
    Ok(())
}
