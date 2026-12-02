use anchor_lang::prelude::*;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum Side {
    Long,
    Short,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum PositionStatus {
    PendingOpen,
    Open,
    PendingClose,
    PendingMulligan,
    Closed,
    Mulliganed,
    Liquidated,
    Rejected,
    Cancelled,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum PendingKind {
    None,
    Open,
    Close,
    Mulligan,
}

/// `reject_reason` values.
pub mod reject_reason {
    pub const NONE: u8 = 0;
    pub const SLIPPAGE: u8 = 1;
    pub const SIZE: u8 = 2;
    pub const OI_CAP: u8 = 3;
    pub const UTILIZATION: u8 = 4;
}

/// A trade (PDA `b"position", owner, nonce_le`). Field order is fixed (SPEC 3.2):
/// owner at byte offset 8, status at byte offset 81.
#[account]
#[derive(InitSpace, Debug)]
pub struct Position {
    pub owner: Pubkey,
    pub market: Pubkey,
    pub nonce: u64,
    pub side: Side,
    pub status: PositionStatus,
    pub collateral: u64,
    pub size_usd: u64,
    pub entry_price: u64,
    pub opened_at: i64,
    /// 255 = no mulligan.
    pub mulligan_window_index: u8,
    pub mulligan_until: i64,
    pub mulligan_premium: u64,
    pub mulligan_cap: u64,
    pub reserved: u64,
    pub pending: PendingKind,
    pub requested_at: i64,
    pub acceptable_price: u64,
    pub escrow: u64,
    pub exit_price: u64,
    pub pnl: i64,
    pub refund: u64,
    pub fees_paid: u64,
    pub closed_at: i64,
    /// 0 none, 1 slippage, 2 size, 3 oi cap, 4 utilization.
    pub reject_reason: u8,
    pub bump: u8,
}

impl Position {
    pub fn is_long(&self) -> bool {
        self.side == Side::Long
    }

    /// Open, or open with a pending close/mulligan: the states that hold collateral and a reserve.
    pub fn is_live(&self) -> bool {
        matches!(
            self.status,
            PositionStatus::Open | PositionStatus::PendingClose | PositionStatus::PendingMulligan
        )
    }

    /// Terminal states whose account may be closed.
    pub fn is_settled(&self) -> bool {
        matches!(
            self.status,
            PositionStatus::Closed
                | PositionStatus::Mulliganed
                | PositionStatus::Liquidated
                | PositionStatus::Rejected
                | PositionStatus::Cancelled
        )
    }
}
