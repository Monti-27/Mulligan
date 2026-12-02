use anchor_lang::prelude::*;

use crate::constants::MAX_MULLIGAN_WINDOWS;
use crate::errors::MulliganError;

/// One priced mulligan window slot.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, Default, InitSpace, PartialEq, Eq)]
pub struct MulliganWindow {
    pub seconds: u32,
    pub sqrt_day_fraction_1e6: u32,
    pub enabled: bool,
}

/// A perpetual market (PDA `b"market", symbol`). Field order is fixed (SPEC 3.2).
#[account]
#[derive(InitSpace, Debug)]
pub struct Market {
    pub symbol: [u8; 8],
    pub symbol_len: u8,
    pub feed_id: [u8; 32],
    pub sigma_daily_bps: u32,
    pub sigma_floor_bps: u32,
    pub sigma_max_step_bps: u32,
    pub sigma_updated_at: i64,
    pub long_oi: u64,
    pub short_oi: u64,
    pub max_oi_bps: u16,
    pub max_position_usd: u64,
    pub min_collateral: u64,
    pub min_leverage_x10: u16,
    pub max_leverage_x10: u16,
    pub maintenance_bps: u16,
    pub max_profit_bps: u16,
    pub mulligan_windows: [MulliganWindow; 4],
    pub bump: u8,
}

impl Market {
    /// The enabled window at `index`.
    pub fn window(&self, index: u8) -> Result<MulliganWindow> {
        let window = self
            .mulligan_windows
            .get(index as usize)
            .copied()
            .ok_or_else(|| error!(MulliganError::MulliganWindowDisabled))?;
        require!(window.enabled, MulliganError::MulliganWindowDisabled);
        Ok(window)
    }

    /// Window at `index` regardless of `enabled` (used at fill for a request already accepted).
    pub fn window_at(&self, index: u8) -> Result<MulliganWindow> {
        self.mulligan_windows
            .get(index as usize)
            .copied()
            .ok_or_else(|| error!(MulliganError::MulliganWindowDisabled))
    }

    pub fn side_oi(&self, long: bool) -> u64 {
        if long {
            self.long_oi
        } else {
            self.short_oi
        }
    }

    pub fn set_side_oi(&mut self, long: bool, value: u64) {
        if long {
            self.long_oi = value;
        } else {
            self.short_oi = value;
        }
    }
}

/// Builds the fixed window array; slots past `windows.len()` are disabled.
pub fn build_windows(windows: &[(u32, u32)]) -> Result<[MulliganWindow; MAX_MULLIGAN_WINDOWS]> {
    require!(windows.len() <= MAX_MULLIGAN_WINDOWS, MulliganError::InvalidParams);
    let mut out = [MulliganWindow::default(); MAX_MULLIGAN_WINDOWS];
    for (slot, (seconds, sqrt)) in out.iter_mut().zip(windows.iter()) {
        *slot = MulliganWindow {
            seconds: *seconds,
            sqrt_day_fraction_1e6: *sqrt,
            enabled: true,
        };
    }
    Ok(out)
}
