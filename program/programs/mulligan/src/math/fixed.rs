//! Checked integer helpers. Every intermediate value is `u128`/`i128`.

use anchor_lang::prelude::*;

use crate::errors::MulliganError;

/// `ceil_div(a, b) = (a + b - 1) / b`. Fails on `b == 0` or overflow.
pub fn ceil_div(a: u128, b: u128) -> Result<u128> {
    require!(b > 0, MulliganError::MathOverflow);
    let numerator = a
        .checked_add(b - 1)
        .ok_or_else(|| error!(MulliganError::MathOverflow))?;
    Ok(numerator / b)
}

/// Floor division rounding toward negative infinity. `b` must be positive.
pub fn floor_div(a: i128, b: i128) -> Result<i128> {
    require!(b > 0, MulliganError::MathOverflow);
    let quotient = a / b;
    if a % b != 0 && a < 0 {
        quotient
            .checked_sub(1)
            .ok_or_else(|| error!(MulliganError::MathOverflow))
    } else {
        Ok(quotient)
    }
}

pub fn mul(a: u128, b: u128) -> Result<u128> {
    a.checked_mul(b).ok_or_else(|| error!(MulliganError::MathOverflow))
}

pub fn add(a: u128, b: u128) -> Result<u128> {
    a.checked_add(b).ok_or_else(|| error!(MulliganError::MathOverflow))
}

pub fn sub(a: u128, b: u128) -> Result<u128> {
    a.checked_sub(b).ok_or_else(|| error!(MulliganError::MathOverflow))
}

/// `a * b / c`, floor.
pub fn mul_div_floor(a: u128, b: u128, c: u128) -> Result<u128> {
    require!(c > 0, MulliganError::MathOverflow);
    Ok(mul(a, b)? / c)
}

pub fn to_u64(v: u128) -> Result<u64> {
    u64::try_from(v).map_err(|_| error!(MulliganError::MathOverflow))
}

pub fn to_i64(v: i128) -> Result<i64> {
    i64::try_from(v).map_err(|_| error!(MulliganError::MathOverflow))
}

/// `u64` addition used for account counters.
pub fn add_u64(a: u64, b: u64) -> Result<u64> {
    a.checked_add(b).ok_or_else(|| error!(MulliganError::MathOverflow))
}

/// `u64` subtraction used for account counters.
pub fn sub_u64(a: u64, b: u64) -> Result<u64> {
    a.checked_sub(b).ok_or_else(|| error!(MulliganError::MathOverflow))
}

/// Integer square root (floor) via Newton's method.
pub fn isqrt(n: u128) -> u128 {
    if n < 2 {
        return n;
    }
    let mut x = n;
    let mut y = x.div_ceil(2);
    while y < x {
        x = y;
        y = (x + n / x) / 2;
    }
    x
}

/// `10^exp` as `u128`, `None` above `10^38`.
pub fn pow10(exp: u32) -> Option<u128> {
    10u128.checked_pow(exp)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ceil_div_rounds_up() {
        assert_eq!(ceil_div(10, 3).unwrap(), 4);
        assert_eq!(ceil_div(9, 3).unwrap(), 3);
        assert_eq!(ceil_div(0, 3).unwrap(), 0);
        assert!(ceil_div(1, 0).is_err());
        assert!(ceil_div(u128::MAX, 2).is_err());
    }

    #[test]
    fn floor_div_rounds_toward_negative_infinity() {
        assert_eq!(floor_div(7, 2).unwrap(), 3);
        assert_eq!(floor_div(-7, 2).unwrap(), -4);
        assert_eq!(floor_div(-6, 2).unwrap(), -3);
        assert_eq!(floor_div(-1, 1_000).unwrap(), -1);
        assert_eq!(floor_div(0, 5).unwrap(), 0);
        assert!(floor_div(1, 0).is_err());
    }

    #[test]
    fn isqrt_is_floor() {
        for n in 0u128..10_000 {
            let r = isqrt(n);
            assert!(r * r <= n && (r + 1) * (r + 1) > n, "n={n}");
        }
        assert_eq!(isqrt(6_944_444_444), 83_333);
        assert_eq!(isqrt(u128::MAX), 18_446_744_073_709_551_615);
    }

    #[test]
    fn conversions_are_checked() {
        assert!(to_u64(u64::MAX as u128 + 1).is_err());
        assert!(to_i64(i64::MIN as i128 - 1).is_err());
        assert_eq!(to_i64(-5).unwrap(), -5);
    }
}
