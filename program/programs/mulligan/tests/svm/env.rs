//! LiteSVM harness: loads `target/deploy/mulligan.so`, fakes USDC and Pyth accounts,
//! and builds instructions from the program's generated client types.

use anchor_lang::prelude::{Clock, Pubkey};
use anchor_lang::solana_program::instruction::Instruction;
use anchor_lang::solana_program::program_pack::Pack;
use anchor_lang::{system_program, AccountDeserialize, AccountSerialize, InstructionData, ToAccountMetas};
use anchor_spl::associated_token::{self, get_associated_token_address};
use anchor_spl::token::spl_token;
use litesvm::types::TransactionResult;
use litesvm::LiteSVM;
use pyth_solana_receiver_sdk::price_update::{PriceFeedMessage, PriceUpdateV2, VerificationLevel};
use solana_account::Account;
use solana_keypair::Keypair;
use solana_message::{Message, VersionedMessage};
use solana_signer::Signer;
use solana_transaction::versioned::VersionedTransaction;
use mulligan::errors::MulliganError;
use mulligan::{Config, Market, Pool, Position, Side, UserAccount};

pub const E8: u64 = 100_000_000;
pub const USDC: u64 = 1_000_000;
pub const START_TS: i64 = 1_765_000_000;
pub const SOL_PRICE: i64 = 150 * E8 as i64;

/// Values from `program/config/devnet.json`, mirrored for the tests.
pub mod params {
    pub const OPEN_FEE_BPS: u16 = 6;
    pub const CLOSE_FEE_BPS: u16 = 6;
    pub const PROTOCOL_SHARE_BPS: u16 = 2_500;
    pub const MULLIGAN_MARKUP_BPS: u32 = 18_000;
    pub const MAX_PRICE_AGE_S: u32 = 10;
    pub const MAX_FILL_DELAY_S: u32 = 10;
    pub const CANCEL_AFTER_S: u32 = 30;
    pub const MAX_CONF_BPS: u16 = 50;
    pub const FAUCET_AMOUNT: u64 = 1_000_000_000;
    pub const FAUCET_COOLDOWN_S: u32 = 86_400;
    pub const MAX_UTILIZATION_BPS: u16 = 8_000;
    pub const SIGMA_DAILY_BPS: u32 = 331;
    pub const SIGMA_FLOOR_BPS: u32 = 250;
    pub const SIGMA_MAX_STEP_BPS: u32 = 2_500;
    pub const MAX_OI_BPS: u16 = 2_500;
    pub const MAX_POSITION_USD: u64 = 10_000_000_000;
    pub const MIN_COLLATERAL: u64 = 1_000_000;
    pub const MIN_LEVERAGE_X10: u16 = 20;
    pub const MAX_LEVERAGE_X10: u16 = 200;
    pub const MAINTENANCE_BPS: u16 = 50;
    pub const MAX_PROFIT_BPS: u16 = 10_000;
    pub const WINDOWS: [(u32, u32); 2] = [(600, 83_333), (3_600, 204_124)];
    pub const SEED_LIQUIDITY: u64 = 1_000_000_000_000;
}

pub struct Env {
    pub svm: LiteSVM,
    pub admin: Keypair,
    pub executor: Keypair,
    pub rent_payer: Keypair,
    pub lp: Keypair,
    pub usdc_mint: Pubkey,
    pub config: Pubkey,
    pub pool: Pubkey,
    pub vault: Pubkey,
    pub lp_mint: Pubkey,
    pub market: Pubkey,
    pub price_update: Pubkey,
    pub feed_id: [u8; 32],
}

pub fn pda(seeds: &[&[u8]]) -> Pubkey {
    Pubkey::find_program_address(seeds, &mulligan::ID).0
}

pub fn user_pda(owner: &Pubkey) -> Pubkey {
    pda(&[mulligan::USER_SEED, owner.as_ref()])
}

pub fn position_pda(owner: &Pubkey, nonce: u64) -> Pubkey {
    pda(&[mulligan::POSITION_SEED, owner.as_ref(), &nonce.to_le_bytes()])
}

/// Loads the program binary, or `None` (test skipped) when it was not built.
/// Set `MULLIGAN_REQUIRE_SO=1` (the Anchor.toml test script does) to fail instead.
fn program_bytes() -> Option<Vec<u8>> {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../../target/deploy/mulligan.so");
    match std::fs::read(path) {
        Ok(bytes) => Some(bytes),
        Err(err) if std::env::var("MULLIGAN_REQUIRE_SO").is_ok() => {
            panic!("{path}: {err}. Run `anchor build -- --features devnet` first.")
        }
        Err(_) => {
            eprintln!("skipped: {path} not found (run `anchor test -- --features devnet`)");
            None
        }
    }
}

pub fn expect_mulligan_error(res: TransactionResult, expected: MulliganError) {
    let code = u32::from(expected);
    match res {
        Ok(_) => panic!("expected {expected:?}, transaction succeeded"),
        Err(failed) => {
            let err = format!("{:?}", failed.err);
            assert!(
                err.ends_with(&format!("Custom({code}))")),
                "expected {expected:?} ({code}), got {err}; logs: {:#?}",
                failed.meta.logs
            );
        }
    }
}

pub fn expect_ok(res: TransactionResult) {
    if let Err(failed) = res {
        panic!("transaction failed: {:?}; logs: {:#?}", failed.err, failed.meta.logs);
    }
}

impl Env {
    /// A fully initialized protocol: config, pool seeded by `lp`, SOL market, price at $150.
    pub fn new() -> Option<Self> {
        Self::build(false)
    }

    /// Same, with config.usdc_mint set to the program's test mint (devnet feature).
    #[cfg(feature = "devnet")]
    pub fn with_test_mint() -> Option<Self> {
        Self::build(true)
    }

    fn build(test_mint: bool) -> Option<Self> {
        let bytes = program_bytes()?;
        let mut svm = LiteSVM::new();
        svm.add_program(mulligan::ID, &bytes).expect("program loads");
        let admin = Keypair::new();
        let executor = Keypair::new();
        let rent_payer = Keypair::new();
        let lp = Keypair::new();
        for k in [&admin, &executor, &rent_payer, &lp] {
            svm.airdrop(&k.pubkey(), 100_000_000_000).expect("airdrop");
        }
        let mut env = Self {
            svm,
            usdc_mint: Pubkey::new_unique(),
            config: pda(&[mulligan::CONFIG_SEED]),
            pool: pda(&[mulligan::POOL_SEED]),
            vault: pda(&[mulligan::VAULT_SEED]),
            lp_mint: pda(&[mulligan::LP_MINT_SEED]),
            market: pda(&[mulligan::MARKET_SEED, b"SOL"]),
            price_update: Pubkey::new_unique(),
            feed_id: [7u8; 32],
            admin,
            executor,
            rent_payer,
            lp,
        };
        env.set_time(START_TS);
        if test_mint {
            env.create_test_mint();
        } else {
            env.write_mint(env.usdc_mint, env.admin.pubkey());
        }
        env.initialize();
        env.create_market();
        let lp_key = env.lp.pubkey();
        env.fund_usdc(&lp_key, params::SEED_LIQUIDITY);
        let lp = env.lp.insecure_clone();
        expect_ok(env.lp_deposit(&lp, params::SEED_LIQUIDITY));
        env.set_price(SOL_PRICE, 0, -8, START_TS);
        Some(env)
    }

    // ---- clock, accounts, transactions ----

    pub fn now(&self) -> i64 {
        self.svm.get_sysvar::<Clock>().unix_timestamp
    }

    pub fn set_time(&mut self, unix: i64) {
        let mut clock = self.svm.get_sysvar::<Clock>();
        clock.unix_timestamp = unix;
        clock.slot += 1;
        self.svm.set_sysvar(&clock);
    }

    pub fn advance(&mut self, secs: i64) {
        let t = self.now() + secs;
        self.set_time(t);
    }

    pub fn send(&mut self, ixs: &[Instruction], signers: &[&Keypair]) -> TransactionResult {
        self.svm.expire_blockhash();
        let payer = signers[0].pubkey();
        let msg = Message::new_with_blockhash(ixs, Some(&payer), &self.svm.latest_blockhash());
        let tx = VersionedTransaction::try_new(VersionedMessage::Legacy(msg), signers)
            .expect("signs");
        self.svm.send_transaction(tx)
    }

    pub fn fetch<T: AccountDeserialize>(&self, address: &Pubkey) -> T {
        let account = self.svm.get_account(address).expect("account exists");
        T::try_deserialize(&mut account.data.as_slice()).expect("deserializes")
    }

    pub fn position(&self, owner: &Pubkey, nonce: u64) -> Position {
        self.fetch(&position_pda(owner, nonce))
    }

    pub fn pool_state(&self) -> Pool {
        self.fetch(&self.pool)
    }

    pub fn market_state(&self) -> Market {
        self.fetch(&self.market)
    }

    pub fn user_state(&self, owner: &Pubkey) -> UserAccount {
        self.fetch(&user_pda(owner))
    }

    pub fn config_state(&self) -> Config {
        self.fetch(&self.config)
    }

    pub fn token_balance(&self, address: &Pubkey) -> u64 {
        let account = self.svm.get_account(address).expect("token account exists");
        spl_token::state::Account::unpack(&account.data).expect("token account").amount
    }

    pub fn usdc_ata(&self, owner: &Pubkey) -> Pubkey {
        get_associated_token_address(owner, &self.usdc_mint)
    }

    /// `vault.amount == total_assets + escrow + collateral_locked + protocol_fees`.
    pub fn assert_invariant(&self) {
        let p = self.pool_state();
        let vault = self.token_balance(&self.vault);
        assert_eq!(
            vault,
            p.total_assets + p.escrow + p.collateral_locked + p.protocol_fees,
            "pool invariant broken: {p:?}"
        );
    }

    fn write_mint(&mut self, address: Pubkey, authority: Pubkey) {
        let mint = spl_token::state::Mint {
            mint_authority: Some(authority).into(),
            supply: 0,
            decimals: 6,
            is_initialized: true,
            freeze_authority: None.into(),
        };
        let mut data = vec![0u8; spl_token::state::Mint::LEN];
        spl_token::state::Mint::pack(mint, &mut data).expect("packs");
        self.write_account(address, data, spl_token::ID);
    }

    fn write_account(&mut self, address: Pubkey, data: Vec<u8>, owner: Pubkey) {
        let lamports = self.svm.minimum_balance_for_rent_exemption(data.len());
        let account = Account { lamports, data, owner, executable: false, rent_epoch: 0 };
        self.svm.set_account(address, account).expect("sets account");
    }

    /// Sets `owner`'s USDC ATA balance (creating the ATA).
    pub fn fund_usdc(&mut self, owner: &Pubkey, amount: u64) {
        let state = spl_token::state::Account {
            mint: self.usdc_mint,
            owner: *owner,
            amount,
            delegate: None.into(),
            state: spl_token::state::AccountState::Initialized,
            is_native: None.into(),
            delegated_amount: 0,
            close_authority: None.into(),
        };
        let mut data = vec![0u8; spl_token::state::Account::LEN];
        spl_token::state::Account::pack(state, &mut data).expect("packs");
        let ata = self.usdc_ata(owner);
        self.write_account(ata, data, spl_token::ID);
    }

    /// A trader with SOL for fees and `usdc` in their ATA.
    pub fn new_trader(&mut self, usdc: u64) -> Keypair {
        let trader = Keypair::new();
        self.svm.airdrop(&trader.pubkey(), 10_000_000_000).expect("airdrop");
        self.fund_usdc(&trader.pubkey(), usdc);
        trader
    }

    /// Writes a `PriceUpdateV2` (owned by the Pyth receiver) with Full verification.
    pub fn set_price(&mut self, price: i64, conf: u64, exponent: i32, publish_time: i64) {
        self.set_price_update(price, conf, exponent, publish_time, VerificationLevel::Full);
    }

    pub fn set_price_update(
        &mut self,
        price: i64,
        conf: u64,
        exponent: i32,
        publish_time: i64,
        verification_level: VerificationLevel,
    ) {
        let update = PriceUpdateV2 {
            write_authority: Pubkey::new_unique(),
            verification_level,
            price_message: PriceFeedMessage {
                feed_id: self.feed_id,
                price,
                conf,
                exponent,
                publish_time,
                prev_publish_time: publish_time - 1,
                ema_price: price,
                ema_conf: conf,
            },
            posted_slot: 1,
        };
        let mut data = Vec::with_capacity(PriceUpdateV2::LEN);
        update.try_serialize(&mut data).expect("serializes");
        self.write_account(self.price_update, data, pyth_solana_receiver_sdk::ID);
    }

    // ---- setup instructions ----

    #[cfg(feature = "devnet")]
    fn create_test_mint(&mut self) {
        let mint = pda(&[mulligan::TEST_USDC_SEED]);
        let ix = Instruction::new_with_bytes(
            mulligan::ID,
            &mulligan::instruction::CreateTestMint {}.data(),
            mulligan::accounts::CreateTestMint {
                admin: self.admin.pubkey(),
                test_usdc_mint: mint,
                mint_authority: pda(&[mulligan::MINT_AUTHORITY_SEED]),
                token_program: spl_token::ID,
                system_program: system_program::ID,
            }
            .to_account_metas(None),
        );
        let admin = self.admin.insecure_clone();
        expect_ok(self.send(&[ix], &[&admin]));
        self.usdc_mint = mint;
    }

    #[cfg(not(feature = "devnet"))]
    fn create_test_mint(&mut self) {
        panic!("create_test_mint needs the devnet feature");
    }

    #[cfg(feature = "devnet")]
    pub fn faucet(&mut self, owner: &Keypair) -> TransactionResult {
        let ix = Instruction::new_with_bytes(
            mulligan::ID,
            &mulligan::instruction::Faucet {}.data(),
            mulligan::accounts::Faucet {
                owner: owner.pubkey(),
                rent_payer: self.rent_payer.pubkey(),
                config: self.config,
                user_account: user_pda(&owner.pubkey()),
                usdc_mint: self.usdc_mint,
                mint_authority: pda(&[mulligan::MINT_AUTHORITY_SEED]),
                owner_usdc: self.usdc_ata(&owner.pubkey()),
                token_program: spl_token::ID,
                associated_token_program: associated_token::ID,
                system_program: system_program::ID,
            }
            .to_account_metas(None),
        );
        let rent_payer = self.rent_payer.insecure_clone();
        self.send(&[ix], &[owner, &rent_payer])
    }

    pub fn close_settled(&mut self, owner: &Pubkey, nonce: u64) -> TransactionResult {
        let closer = self.executor.insecure_clone();
        let ix = Instruction::new_with_bytes(
            mulligan::ID,
            &mulligan::instruction::CloseSettled {}.data(),
            mulligan::accounts::CloseSettled {
                closer: closer.pubkey(),
                config: self.config,
                position: position_pda(owner, nonce),
                rent_payer: self.rent_payer.pubkey(),
            }
            .to_account_metas(None),
        );
        self.send(&[ix], &[&closer])
    }

    fn initialize(&mut self) {
        let ix = Instruction::new_with_bytes(
            mulligan::ID,
            &mulligan::instruction::Initialize {
                args: mulligan::InitializeArgs {
                    executor: self.executor.pubkey(),
                    rent_payer: self.rent_payer.pubkey(),
                    open_fee_bps: params::OPEN_FEE_BPS,
                    close_fee_bps: params::CLOSE_FEE_BPS,
                    protocol_share_bps: params::PROTOCOL_SHARE_BPS,
                    mulligan_markup_bps: params::MULLIGAN_MARKUP_BPS,
                    max_price_age_s: params::MAX_PRICE_AGE_S,
                    max_fill_delay_s: params::MAX_FILL_DELAY_S,
                    cancel_after_s: params::CANCEL_AFTER_S,
                    max_conf_bps: params::MAX_CONF_BPS,
                    faucet_amount: params::FAUCET_AMOUNT,
                    faucet_cooldown_s: params::FAUCET_COOLDOWN_S,
                    max_utilization_bps: params::MAX_UTILIZATION_BPS,
                },
            }
            .data(),
            mulligan::accounts::Initialize {
                admin: self.admin.pubkey(),
                config: self.config,
                pool: self.pool,
                usdc_mint: self.usdc_mint,
                vault: self.vault,
                lp_mint: self.lp_mint,
                token_program: spl_token::ID,
                system_program: system_program::ID,
            }
            .to_account_metas(None),
        );
        let admin = self.admin.insecure_clone();
        expect_ok(self.send(&[ix], &[&admin]));
    }

    fn create_market(&mut self) {
        let ix = Instruction::new_with_bytes(
            mulligan::ID,
            &mulligan::instruction::CreateMarket {
                args: mulligan::CreateMarketArgs {
                    symbol: "SOL".to_string(),
                    feed_id: self.feed_id,
                    sigma_daily_bps: params::SIGMA_DAILY_BPS,
                    sigma_floor_bps: params::SIGMA_FLOOR_BPS,
                    sigma_max_step_bps: params::SIGMA_MAX_STEP_BPS,
                    max_oi_bps: params::MAX_OI_BPS,
                    max_position_usd: params::MAX_POSITION_USD,
                    min_collateral: params::MIN_COLLATERAL,
                    min_leverage_x10: params::MIN_LEVERAGE_X10,
                    max_leverage_x10: params::MAX_LEVERAGE_X10,
                    maintenance_bps: params::MAINTENANCE_BPS,
                    max_profit_bps: params::MAX_PROFIT_BPS,
                    mulligan_windows: params::WINDOWS
                        .iter()
                        .map(|(seconds, sqrt)| mulligan::MulliganWindowArgs {
                            seconds: *seconds,
                            sqrt_day_fraction_1e6: *sqrt,
                        })
                        .collect(),
                },
            }
            .data(),
            mulligan::accounts::CreateMarket {
                admin: self.admin.pubkey(),
                config: self.config,
                market: self.market,
                system_program: system_program::ID,
            }
            .to_account_metas(None),
        );
        let admin = self.admin.insecure_clone();
        expect_ok(self.send(&[ix], &[&admin]));
    }

    // ---- user instructions ----

    pub fn lp_deposit(&mut self, owner: &Keypair, amount: u64) -> TransactionResult {
        let ix = Instruction::new_with_bytes(
            mulligan::ID,
            &mulligan::instruction::LpDeposit { amount }.data(),
            mulligan::accounts::LpDeposit {
                owner: owner.pubkey(),
                rent_payer: self.rent_payer.pubkey(),
                config: self.config,
                pool: self.pool,
                vault: self.vault,
                lp_mint: self.lp_mint,
                owner_usdc: self.usdc_ata(&owner.pubkey()),
                owner_lp: get_associated_token_address(&owner.pubkey(), &self.lp_mint),
                token_program: spl_token::ID,
                associated_token_program: associated_token::ID,
                system_program: system_program::ID,
            }
            .to_account_metas(None),
        );
        let rent_payer = self.rent_payer.insecure_clone();
        self.send(&[ix], &[owner, &rent_payer])
    }

    pub fn lp_withdraw(&mut self, owner: &Keypair, shares: u64) -> TransactionResult {
        let ix = Instruction::new_with_bytes(
            mulligan::ID,
            &mulligan::instruction::LpWithdraw { shares }.data(),
            mulligan::accounts::LpWithdraw {
                owner: owner.pubkey(),
                rent_payer: self.rent_payer.pubkey(),
                config: self.config,
                pool: self.pool,
                vault: self.vault,
                lp_mint: self.lp_mint,
                usdc_mint: self.usdc_mint,
                owner_usdc: self.usdc_ata(&owner.pubkey()),
                owner_lp: get_associated_token_address(&owner.pubkey(), &self.lp_mint),
                token_program: spl_token::ID,
                associated_token_program: associated_token::ID,
                system_program: system_program::ID,
            }
            .to_account_metas(None),
        );
        let rent_payer = self.rent_payer.insecure_clone();
        self.send(&[ix], &[owner, &rent_payer])
    }

    pub fn request_open(&mut self, owner: &Keypair, req: OpenReq) -> TransactionResult {
        let nonce = self
            .svm
            .get_account(&user_pda(&owner.pubkey()))
            .map(|_| self.user_state(&owner.pubkey()).next_nonce)
            .unwrap_or(0);
        let ix = Instruction::new_with_bytes(
            mulligan::ID,
            &mulligan::instruction::RequestOpen {
                args: mulligan::RequestOpenArgs {
                    nonce,
                    side: req.side,
                    collateral: req.collateral,
                    leverage_x10: req.leverage_x10,
                    mulligan_window_index: req.mulligan_window_index,
                    acceptable_price: req.acceptable_price,
                },
            }
            .data(),
            mulligan::accounts::RequestOpen {
                owner: owner.pubkey(),
                rent_payer: self.rent_payer.pubkey(),
                config: self.config,
                market: self.market,
                pool: self.pool,
                vault: self.vault,
                user_account: user_pda(&owner.pubkey()),
                position: position_pda(&owner.pubkey(), nonce),
                owner_usdc: self.usdc_ata(&owner.pubkey()),
                token_program: spl_token::ID,
                system_program: system_program::ID,
            }
            .to_account_metas(None),
        );
        let rent_payer = self.rent_payer.insecure_clone();
        self.send(&[ix], &[owner, &rent_payer])
    }

    pub fn execute_open(&mut self, owner: &Pubkey, nonce: u64) -> TransactionResult {
        let ix = Instruction::new_with_bytes(
            mulligan::ID,
            &mulligan::instruction::ExecuteOpen {}.data(),
            mulligan::accounts::ExecuteOpen {
                executor: self.executor.pubkey(),
                config: self.config,
                market: self.market,
                pool: self.pool,
                vault: self.vault,
                position: position_pda(owner, nonce),
                user_account: user_pda(owner),
                owner_usdc: self.usdc_ata(owner),
                price_update: self.price_update,
                token_program: spl_token::ID,
            }
            .to_account_metas(None),
        );
        let executor = self.executor.insecure_clone();
        self.send(&[ix], &[&executor])
    }

    pub fn request_close(&mut self, owner: &Keypair, nonce: u64, acceptable_price: u64) -> TransactionResult {
        let ix = Instruction::new_with_bytes(
            mulligan::ID,
            &mulligan::instruction::RequestClose { acceptable_price }.data(),
            mulligan::accounts::RequestClose {
                owner: owner.pubkey(),
                position: position_pda(&owner.pubkey(), nonce),
            }
            .to_account_metas(None),
        );
        self.send(&[ix], &[owner])
    }

    pub fn execute_close(&mut self, owner: &Pubkey, nonce: u64) -> TransactionResult {
        let ix = Instruction::new_with_bytes(
            mulligan::ID,
            &mulligan::instruction::ExecuteClose {}.data(),
            mulligan::accounts::ExecuteClose {
                executor: self.executor.pubkey(),
                config: self.config,
                market: self.market,
                pool: self.pool,
                vault: self.vault,
                position: position_pda(owner, nonce),
                owner_usdc: self.usdc_ata(owner),
                price_update: self.price_update,
                token_program: spl_token::ID,
            }
            .to_account_metas(None),
        );
        let executor = self.executor.insecure_clone();
        self.send(&[ix], &[&executor])
    }

    pub fn request_mulligan(&mut self, owner: &Keypair, nonce: u64) -> TransactionResult {
        let ix = Instruction::new_with_bytes(
            mulligan::ID,
            &mulligan::instruction::RequestMulligan {}.data(),
            mulligan::accounts::RequestMulligan {
                owner: owner.pubkey(),
                position: position_pda(&owner.pubkey(), nonce),
            }
            .to_account_metas(None),
        );
        self.send(&[ix], &[owner])
    }

    pub fn execute_mulligan(&mut self, owner: &Pubkey, nonce: u64) -> TransactionResult {
        let ix = Instruction::new_with_bytes(
            mulligan::ID,
            &mulligan::instruction::ExecuteMulligan {}.data(),
            mulligan::accounts::ExecuteMulligan {
                executor: self.executor.pubkey(),
                config: self.config,
                market: self.market,
                pool: self.pool,
                vault: self.vault,
                position: position_pda(owner, nonce),
                user_account: user_pda(owner),
                owner_usdc: self.usdc_ata(owner),
                price_update: self.price_update,
                token_program: spl_token::ID,
            }
            .to_account_metas(None),
        );
        let executor = self.executor.insecure_clone();
        self.send(&[ix], &[&executor])
    }

    pub fn liquidate(&mut self, owner: &Pubkey, nonce: u64) -> TransactionResult {
        let liquidator = Keypair::new();
        self.svm.airdrop(&liquidator.pubkey(), 1_000_000_000).expect("airdrop");
        let ix = Instruction::new_with_bytes(
            mulligan::ID,
            &mulligan::instruction::Liquidate {}.data(),
            mulligan::accounts::Liquidate {
                liquidator: liquidator.pubkey(),
                config: self.config,
                market: self.market,
                pool: self.pool,
                vault: self.vault,
                position: position_pda(owner, nonce),
                user_account: user_pda(owner),
                owner_usdc: self.usdc_ata(owner),
                price_update: self.price_update,
                token_program: spl_token::ID,
            }
            .to_account_metas(None),
        );
        self.send(&[ix], &[&liquidator])
    }

    pub fn cancel_request(&mut self, owner: &Keypair, nonce: u64) -> TransactionResult {
        let ix = Instruction::new_with_bytes(
            mulligan::ID,
            &mulligan::instruction::CancelRequest {}.data(),
            mulligan::accounts::CancelRequest {
                owner: owner.pubkey(),
                config: self.config,
                pool: self.pool,
                vault: self.vault,
                position: position_pda(&owner.pubkey(), nonce),
                owner_usdc: self.usdc_ata(&owner.pubkey()),
                token_program: spl_token::ID,
            }
            .to_account_metas(None),
        );
        self.send(&[ix], &[owner])
    }

    pub fn set_sigma(&mut self, sigma_daily_bps: u32) -> TransactionResult {
        let ix = Instruction::new_with_bytes(
            mulligan::ID,
            &mulligan::instruction::SetSigma { sigma_daily_bps }.data(),
            mulligan::accounts::SetSigma {
                executor: self.executor.pubkey(),
                config: self.config,
                market: self.market,
            }
            .to_account_metas(None),
        );
        let executor = self.executor.insecure_clone();
        self.send(&[ix], &[&executor])
    }

    /// Requests an open and fills it one second later at `fill_price`.
    pub fn open_filled(&mut self, owner: &Keypair, req: OpenReq, fill_price: i64) -> u64 {
        expect_ok(self.request_open(owner, req));
        let nonce = self.user_state(&owner.pubkey()).next_nonce - 1;
        self.advance(1);
        let t = self.now();
        self.set_price(fill_price, 0, -8, t);
        expect_ok(self.execute_open(&owner.pubkey(), nonce));
        nonce
    }
}

/// `request_open` arguments without the nonce (the harness reads it).
#[derive(Clone, Copy, Debug)]
pub struct OpenReq {
    pub side: Side,
    pub collateral: u64,
    pub leverage_x10: u16,
    pub mulligan_window_index: Option<u8>,
    pub acceptable_price: u64,
}

impl OpenReq {
    /// 100 USDC at 10x long, 10-minute mulligan, wide slippage.
    pub fn long_with_mulligan() -> Self {
        Self {
            side: Side::Long,
            collateral: 100 * USDC,
            leverage_x10: 100,
            mulligan_window_index: Some(0),
            acceptable_price: 1_000_000 * E8,
        }
    }

    pub fn long_plain() -> Self {
        Self { mulligan_window_index: None, ..Self::long_with_mulligan() }
    }
}
