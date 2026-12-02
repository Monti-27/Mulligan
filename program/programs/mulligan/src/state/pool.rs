use anchor_lang::prelude::*;

use crate::errors::MulliganError;
use crate::math::fixed::{add_u64, sub_u64};
use crate::math::pricing::protocol_split;

/// LP pool (PDA `b"pool"`). Field order is fixed (SPEC 3.2).
///
/// Invariant: `vault.amount == total_assets + escrow + collateral_locked + protocol_fees`.
#[account]
#[derive(InitSpace, Debug)]
pub struct Pool {
    pub vault: Pubkey,
    pub lp_mint: Pubkey,
    /// LP-owned assets.
    pub total_assets: u64,
    /// Sum of open positions' reserves.
    pub reserved: u64,
    /// Funds held for pending requests.
    pub escrow: u64,
    /// Collateral of open positions.
    pub collateral_locked: u64,
    /// Protocol share, withdrawable by admin.
    pub protocol_fees: u64,
    pub fees_earned: u64,
    pub premiums_earned: u64,
    pub refunds_paid: u64,
    pub max_utilization_bps: u16,
    pub bump: u8,
    pub vault_bump: u8,
    pub lp_mint_bump: u8,
}

impl Pool {
    /// Splits a fee between the protocol and LPs and books it as fee income.
    pub fn book_fee(&mut self, amount: u64, protocol_share_bps: u16) -> Result<()> {
        self.credit(amount, protocol_share_bps)?;
        self.fees_earned = add_u64(self.fees_earned, amount)?;
        Ok(())
    }

    /// Splits an mulligan premium between the protocol and LPs and books it as premium income.
    pub fn book_premium(&mut self, amount: u64, protocol_share_bps: u16) -> Result<()> {
        self.credit(amount, protocol_share_bps)?;
        self.premiums_earned = add_u64(self.premiums_earned, amount)?;
        Ok(())
    }

    fn credit(&mut self, amount: u64, protocol_share_bps: u16) -> Result<()> {
        let (protocol, lp) = protocol_split(amount, protocol_share_bps)?;
        self.protocol_fees = add_u64(self.protocol_fees, protocol)?;
        self.total_assets = add_u64(self.total_assets, lp)?;
        Ok(())
    }

    /// Moves a pending request's escrow out of `escrow` (the caller transfers or re-books it).
    pub fn release_escrow(&mut self, amount: u64) -> Result<()> {
        self.escrow = sub_u64(self.escrow, amount)?;
        Ok(())
    }

    /// Settles a position: unlocks collateral, releases the reserve, books the close fee,
    /// and moves `collateral - payout - close_fee` (signed) into LP assets.
    pub fn settle(
        &mut self,
        collateral: u64,
        reserve: u64,
        payout: u64,
        close_fee: u64,
        refund: u64,
        protocol_share_bps: u16,
    ) -> Result<()> {
        self.collateral_locked = sub_u64(self.collateral_locked, collateral)?;
        self.reserved = sub_u64(self.reserved, reserve)?;
        let (protocol, _) = protocol_split(close_fee, protocol_share_bps)?;
        // The vault loses `payout`; the protocol keeps its fee share; LPs get the rest.
        let lp_delta = (collateral as i128) - (payout as i128) - (protocol as i128);
        let assets = (self.total_assets as i128)
            .checked_add(lp_delta)
            .ok_or_else(|| error!(MulliganError::MathOverflow))?;
        self.total_assets = u64::try_from(assets).map_err(|_| error!(MulliganError::MathOverflow))?;
        self.protocol_fees = add_u64(self.protocol_fees, protocol)?;
        self.fees_earned = add_u64(self.fees_earned, close_fee)?;
        self.refunds_paid = add_u64(self.refunds_paid, refund)?;
        Ok(())
    }
}
