//! Devnet-only: `create_test_mint` and `faucet`.

use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{self, Mint, MintTo, Token, TokenAccount};

use crate::constants::{CONFIG_SEED, MINT_AUTHORITY_SEED, TEST_USDC_SEED, TOKEN_DECIMALS, USER_SEED};
use crate::errors::MulliganError;
use crate::state::{Config, UserAccount};

#[derive(Accounts)]
pub struct CreateTestMint<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(
        init,
        payer = admin,
        seeds = [TEST_USDC_SEED],
        bump,
        mint::decimals = TOKEN_DECIMALS,
        mint::authority = mint_authority
    )]
    pub test_usdc_mint: Box<Account<'info, Mint>>,
    /// CHECK: PDA that only signs `mint_to` for the test mint.
    #[account(seeds = [MINT_AUTHORITY_SEED], bump)]
    pub mint_authority: UncheckedAccount<'info>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Faucet<'info> {
    pub owner: Signer<'info>,
    #[account(mut, address = config.rent_payer @ MulliganError::Unauthorized)]
    pub rent_payer: Signer<'info>,
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    #[account(
        init_if_needed,
        payer = rent_payer,
        space = 8 + UserAccount::INIT_SPACE,
        seeds = [USER_SEED, owner.key().as_ref()],
        bump
    )]
    pub user_account: Box<Account<'info, UserAccount>>,
    #[account(
        mut,
        seeds = [TEST_USDC_SEED],
        bump,
        address = config.usdc_mint @ MulliganError::InvalidParams
    )]
    pub usdc_mint: Box<Account<'info, Mint>>,
    /// CHECK: PDA mint authority of the test mint; signs `mint_to`.
    #[account(seeds = [MINT_AUTHORITY_SEED], bump)]
    pub mint_authority: UncheckedAccount<'info>,
    #[account(
        init_if_needed,
        payer = rent_payer,
        associated_token::mint = usdc_mint,
        associated_token::authority = owner
    )]
    pub owner_usdc: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

pub fn handle_create_test_mint(_ctx: Context<CreateTestMint>) -> Result<()> {
    Ok(())
}

pub fn handle_faucet(ctx: Context<Faucet>) -> Result<()> {
    let accounts = ctx.accounts;
    let now = Clock::get()?.unix_timestamp;
    let user = &mut accounts.user_account;
    user.ensure_init(accounts.owner.key(), ctx.bumps.user_account);
    if user.last_faucet_at != 0 {
        let ready_at = user
            .last_faucet_at
            .checked_add(accounts.config.faucet_cooldown_s as i64)
            .ok_or_else(|| error!(MulliganError::MathOverflow))?;
        require!(now >= ready_at, MulliganError::FaucetCooldown);
    }
    user.last_faucet_at = now;

    let bump = [ctx.bumps.mint_authority];
    let seeds: &[&[u8]] = &[MINT_AUTHORITY_SEED, &bump];
    token::mint_to(
        CpiContext::new_with_signer(
            accounts.token_program.key(),
            MintTo {
                mint: accounts.usdc_mint.to_account_info(),
                to: accounts.owner_usdc.to_account_info(),
                authority: accounts.mint_authority.to_account_info(),
            },
            &[seeds],
        ),
        accounts.config.faucet_amount,
    )
}
