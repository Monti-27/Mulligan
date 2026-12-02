//! Asserts the on-chain math against `program/tests/fixtures/pricing.json`.
//! `@mulligan/sdk` (A5) runs the same file through its TypeScript mirror.

use serde_json::Value;
use mulligan::math::pnl::{capped_pnl, close_settlement, is_liquidatable, raw_pnl, mulligan_settlement};
use mulligan::math::price::normalize_price_e8;
use mulligan::math::pricing::{
    fee, lp_amount_for_withdraw, lp_shares_for_deposit, max_premium, premium, size_usd,
    sqrt_day_fraction_1e6, withdraw_keeps_utilization,
};
use mulligan::Side;

const FIXTURE: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../tests/fixtures/pricing.json"
));

fn fixture() -> Value {
    serde_json::from_str(FIXTURE).expect("pricing.json parses")
}

fn cases<'a>(f: &'a Value, key: &str) -> &'a Vec<Value> {
    f[key].as_array().unwrap_or_else(|| panic!("missing section {key}"))
}

fn u(v: &Value, key: &str) -> u64 {
    match &v[key] {
        Value::String(s) => s.parse().unwrap_or_else(|_| panic!("{key}: bad u64 {s}")),
        Value::Number(n) => n.as_u64().unwrap_or_else(|| panic!("{key}: bad u64 {n}")),
        other => panic!("{key}: unexpected {other}"),
    }
}

fn i(v: &Value, key: &str) -> i64 {
    match &v[key] {
        Value::String(s) => s.parse().unwrap_or_else(|_| panic!("{key}: bad i64 {s}")),
        Value::Number(n) => n.as_i64().unwrap_or_else(|| panic!("{key}: bad i64 {n}")),
        other => panic!("{key}: unexpected {other}"),
    }
}

fn side(v: &Value) -> Side {
    match v["side"].as_str() {
        Some("long") => Side::Long,
        Some("short") => Side::Short,
        other => panic!("bad side {other:?}"),
    }
}

#[test]
fn fixture_has_enough_cases() {
    let f = fixture();
    let total: usize = f
        .as_object()
        .expect("object")
        .values()
        .map(|v| v.as_array().map_or(0, Vec::len))
        .sum();
    assert!(total >= 20, "only {total} cases");
}

#[test]
fn size_cases() {
    for c in cases(&fixture(), "size") {
        let got = size_usd(u(c, "collateral"), u(c, "leverageX10") as u16).unwrap();
        assert_eq!(got, u(c, "expected"), "{c}");
    }
}

#[test]
fn fee_cases() {
    for c in cases(&fixture(), "fee") {
        assert_eq!(fee(u(c, "size"), u(c, "bps") as u16).unwrap(), u(c, "expected"), "{c}");
    }
}

#[test]
fn sqrt_day_fraction_cases() {
    for c in cases(&fixture(), "sqrtDayFraction") {
        let got = sqrt_day_fraction_1e6(u(c, "seconds") as u32).unwrap();
        assert_eq!(got as u64, u(c, "expected"), "{c}");
    }
}

#[test]
fn premium_cases() {
    for c in cases(&fixture(), "premium") {
        let sqrt = u(c, "sqrtDayFraction1e6") as u32;
        assert_eq!(sqrt_day_fraction_1e6(u(c, "seconds") as u32).unwrap(), sqrt, "{c}");
        let got = premium(
            u(c, "size"),
            u(c, "sigmaDailyBps") as u32,
            sqrt,
            u(c, "mulliganMarkupBps") as u32,
        )
        .unwrap();
        assert_eq!(got, u(c, "expected"), "{c}");
    }
}

#[test]
fn max_premium_cases() {
    for c in cases(&fixture(), "maxPremium") {
        let got = max_premium(
            u(c, "size"),
            u(c, "sigmaDailyBps") as u32,
            u(c, "sigmaMaxStepBps") as u32,
            u(c, "sqrtDayFraction1e6") as u32,
            u(c, "mulliganMarkupBps") as u32,
        )
        .unwrap();
        assert_eq!(got, u(c, "expected"), "{c}");
    }
}

#[test]
fn pnl_cases() {
    for c in cases(&fixture(), "pnl") {
        let (size, entry, exit) = (u(c, "size"), u(c, "entryE8"), u(c, "exitE8"));
        let raw = raw_pnl(side(c), size, entry, exit).unwrap();
        assert_eq!(raw, i(c, "expectedUncapped") as i128, "{c}");
        let capped = capped_pnl(side(c), size, entry, exit, u(c, "maxProfitBps") as u16).unwrap();
        assert_eq!(capped, i(c, "expected"), "{c}");
    }
}

#[test]
fn close_payout_cases() {
    for c in cases(&fixture(), "closePayout") {
        let s = close_settlement(u(c, "collateral"), i(c, "pnl"), u(c, "closeFee")).unwrap();
        assert_eq!(s.payout, u(c, "expected"), "{c}");
    }
}

#[test]
fn mulligan_payout_cases() {
    for c in cases(&fixture(), "mulliganPayout") {
        let s = mulligan_settlement(
            u(c, "collateral"),
            i(c, "pnl"),
            u(c, "mulliganCap"),
            u(c, "closeFee"),
        )
        .unwrap();
        assert_eq!(s.refund, u(c, "expectedRefund"), "{c}");
        assert_eq!(s.payout, u(c, "expectedPayout"), "{c}");
    }
}

#[test]
fn liquidation_cases() {
    for c in cases(&fixture(), "liquidation") {
        let size = u(c, "size");
        let pnl = capped_pnl(
            side(c),
            size,
            u(c, "entryE8"),
            u(c, "markE8"),
            u(c, "maxProfitBps") as u16,
        )
        .unwrap();
        assert_eq!(pnl, i(c, "pnl"), "{c}");
        let close_fee = fee(size, u(c, "closeFeeBps") as u16).unwrap();
        assert_eq!(close_fee, u(c, "closeFee"), "{c}");
        let got = is_liquidatable(
            u(c, "collateral"),
            pnl,
            close_fee,
            size,
            u(c, "maintenanceBps") as u16,
        )
        .unwrap();
        assert_eq!(got, c["expected"].as_bool().expect("bool"), "{c}");
    }
}

#[test]
fn normalize_price_cases() {
    for c in cases(&fixture(), "normalizePrice") {
        let got = normalize_price_e8(i(c, "price"), i(c, "exponent") as i32);
        match &c["expected"] {
            Value::Null => assert!(got.is_err(), "{c}"),
            _ => assert_eq!(got.unwrap(), u(c, "expected"), "{c}"),
        }
    }
}

#[test]
fn lp_deposit_cases() {
    for c in cases(&fixture(), "lpDeposit") {
        let got =
            lp_shares_for_deposit(u(c, "amount"), u(c, "supply"), u(c, "totalAssets")).unwrap();
        assert_eq!(got, u(c, "expected"), "{c}");
    }
}

#[test]
fn lp_withdraw_cases() {
    for c in cases(&fixture(), "lpWithdraw") {
        let (supply, assets) = (u(c, "supply"), u(c, "totalAssets"));
        let amount = lp_amount_for_withdraw(u(c, "shares"), supply, assets).unwrap();
        assert_eq!(amount, u(c, "expectedAmount"), "{c}");
        let allowed = withdraw_keeps_utilization(
            assets,
            amount,
            u(c, "reserved"),
            u(c, "maxUtilizationBps") as u16,
        )
        .unwrap();
        assert_eq!(allowed, c["allowed"].as_bool().expect("bool"), "{c}");
    }
}
