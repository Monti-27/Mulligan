//! LiteSVM integration tests. They need `target/deploy/mulligan.so`:
//! run `anchor test -- --features devnet` (builds the program, then runs `cargo test`).
//! Without the binary each test prints "skipped" and passes, unless `MULLIGAN_REQUIRE_SO=1`.

#[path = "svm/cancel.rs"]
mod cancel;
#[path = "svm/close.rs"]
mod close;
#[path = "svm/env.rs"]
mod env;
#[cfg(feature = "devnet")]
#[path = "svm/faucet.rs"]
mod faucet;
#[path = "svm/liquidate.rs"]
mod liquidate;
#[path = "svm/lp.rs"]
mod lp;
#[path = "svm/open.rs"]
mod open;
#[path = "svm/sigma.rs"]
mod sigma;
#[path = "svm/mulligan.rs"]
mod mulligan_flow;
