pub mod constants;
pub mod errors;
pub mod events;
pub mod instructions;
pub mod math;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

declare_id!("HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz");

#[program]
pub mod mulligan {
    use super::*;

    #[cfg(feature = "devnet")]
    pub fn create_test_mint(ctx: Context<CreateTestMint>) -> Result<()> {
        instructions::faucet::handle_create_test_mint(ctx)
    }

    pub fn initialize(ctx: Context<Initialize>, args: InitializeArgs) -> Result<()> {
        instructions::admin::handle_initialize(ctx, args)
    }

    pub fn update_config(ctx: Context<UpdateConfig>, args: UpdateConfigArgs) -> Result<()> {
        instructions::admin::handle_update_config(ctx, args)
    }

    pub fn create_market(ctx: Context<CreateMarket>, args: CreateMarketArgs) -> Result<()> {
        instructions::market::handle_create_market(ctx, args)
    }

    pub fn update_market(
        ctx: Context<UpdateMarket>,
        symbol: String,
        args: UpdateMarketArgs,
    ) -> Result<()> {
        instructions::market::handle_update_market(ctx, symbol, args)
    }

    pub fn set_sigma(ctx: Context<SetSigma>, sigma_daily_bps: u32) -> Result<()> {
        instructions::sigma::handle_set_sigma(ctx, sigma_daily_bps)
    }

    #[cfg(feature = "devnet")]
    pub fn faucet(ctx: Context<Faucet>) -> Result<()> {
        instructions::faucet::handle_faucet(ctx)
    }

    pub fn lp_deposit(ctx: Context<LpDeposit>, amount: u64) -> Result<()> {
        instructions::lp::handle_lp_deposit(ctx, amount)
    }

    pub fn lp_withdraw(ctx: Context<LpWithdraw>, shares: u64) -> Result<()> {
        instructions::lp::handle_lp_withdraw(ctx, shares)
    }

    pub fn request_open(ctx: Context<RequestOpen>, args: RequestOpenArgs) -> Result<()> {
        instructions::open::handle_request_open(ctx, args)
    }

    pub fn execute_open(ctx: Context<ExecuteOpen>) -> Result<()> {
        instructions::open::handle_execute_open(ctx)
    }

    pub fn request_close(ctx: Context<RequestClose>, acceptable_price: u64) -> Result<()> {
        instructions::close::handle_request_close(ctx, acceptable_price)
    }

    pub fn execute_close(ctx: Context<ExecuteClose>) -> Result<()> {
        instructions::close::handle_execute_close(ctx)
    }

    pub fn request_mulligan(ctx: Context<RequestMulligan>) -> Result<()> {
        instructions::mulligan::handle_request_mulligan(ctx)
    }

    pub fn execute_mulligan(ctx: Context<ExecuteMulligan>) -> Result<()> {
        instructions::mulligan::handle_execute_mulligan(ctx)
    }

    pub fn liquidate(ctx: Context<Liquidate>) -> Result<()> {
        instructions::liquidate::handle_liquidate(ctx)
    }

    pub fn cancel_request(ctx: Context<CancelRequest>) -> Result<()> {
        instructions::cancel::handle_cancel_request(ctx)
    }

    pub fn close_settled(ctx: Context<CloseSettled>) -> Result<()> {
        instructions::settle::handle_close_settled(ctx)
    }

    pub fn withdraw_protocol_fees(ctx: Context<WithdrawProtocolFees>, amount: u64) -> Result<()> {
        instructions::fees::handle_withdraw_protocol_fees(ctx, amount)
    }
}
