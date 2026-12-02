use anchor_lang::prelude::*;

use crate::state::Side;

#[event]
pub struct PositionRequested {
    pub position: Pubkey,
    pub owner: Pubkey,
    /// `PendingKind` as u8: 1 open, 2 close, 3 mulligan.
    pub kind: u8,
    pub requested_at: i64,
}

#[event]
pub struct PositionOpened {
    pub position: Pubkey,
    pub owner: Pubkey,
    pub market: Pubkey,
    pub side: Side,
    pub collateral: u64,
    pub size_usd: u64,
    pub entry_price: u64,
    pub mulligan_premium: u64,
    pub mulligan_until: i64,
}

#[event]
pub struct PositionRejected {
    pub position: Pubkey,
    pub reason: u8,
}

#[event]
pub struct PositionClosed {
    pub position: Pubkey,
    pub exit_price: u64,
    pub pnl: i64,
    pub payout: u64,
}

#[event]
pub struct PositionMulliganed {
    pub position: Pubkey,
    pub exit_price: u64,
    pub pnl: i64,
    pub refund: u64,
    pub payout: u64,
}

#[event]
pub struct PositionLiquidated {
    pub position: Pubkey,
    pub exit_price: u64,
    pub pnl: i64,
    pub auto_mulligan: bool,
    pub refund: u64,
}

#[event]
pub struct RequestCancelled {
    pub position: Pubkey,
}

#[event]
pub struct SigmaUpdated {
    pub market: Pubkey,
    pub sigma_daily_bps: u32,
}

#[event]
pub struct LpDeposited {
    pub owner: Pubkey,
    pub amount: u64,
    pub shares: u64,
}

#[event]
pub struct LpWithdrawn {
    pub owner: Pubkey,
    pub shares: u64,
    pub amount: u64,
}
