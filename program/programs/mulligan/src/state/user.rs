use anchor_lang::prelude::*;

/// Per-user counters (PDA `b"user", owner`). Field order is fixed (SPEC 3.2).
#[account]
#[derive(InitSpace, Debug)]
pub struct UserAccount {
    pub owner: Pubkey,
    pub next_nonce: u64,
    pub last_faucet_at: i64,
    pub trades: u32,
    pub mulligans: u32,
    pub total_refunded: u64,
    pub bump: u8,
}

impl UserAccount {
    /// Sets owner and bump on the first `init_if_needed` touch.
    pub fn ensure_init(&mut self, owner: Pubkey, bump: u8) {
        if self.owner == Pubkey::default() {
            self.owner = owner;
            self.bump = bump;
        }
    }
}
