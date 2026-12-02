use anchor_lang::prelude::*;

/// Global protocol parameters (PDA `b"config"`). Field order is fixed (SPEC 3.2).
#[account]
#[derive(InitSpace, Debug)]
pub struct Config {
    pub admin: Pubkey,
    pub executor: Pubkey,
    pub rent_payer: Pubkey,
    pub usdc_mint: Pubkey,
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
    pub paused: bool,
    pub bump: u8,
}
