"use client";

import NumberFlow, { type Format } from "@number-flow/react";
import { priceFromE8, usdFromBase } from "@/lib/format";

/** Number that rolls its digits when the value changes (NumberFlow). Display only. */
export function AnimatedNumber({ value, format, className, suffix, prefix }: { value: number; format?: Format; className?: string; suffix?: string; prefix?: string }) {
  return <NumberFlow locales="en-US" value={value} format={format} className={className} suffix={suffix} prefix={prefix} willChange />;
}

/** "+" for gains when asked, a true minus sign for negatives. NumberFlow then rolls the magnitude. */
function signOf(value: number, signed: boolean): string {
  if (value < 0) return "−";
  return signed && value > 0 ? "+" : "";
}

interface UsdOptions {
  className?: string;
  decimals?: number;
  signed?: boolean;
  compact?: boolean;
}

export function AnimatedUsd({ value, className, decimals = 2, signed = false, compact = false }: UsdOptions & { value: number }) {
  const format: Format = compact
    ? { notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: 2 }
    : { minimumFractionDigits: decimals, maximumFractionDigits: decimals };
  return <AnimatedNumber value={Math.abs(value)} format={format} prefix={`${signOf(value, signed)}$`} className={className} />;
}

/** Dollar amount from USDC base units. */
export function UsdFlow({ units, ...options }: UsdOptions & { units: bigint | string }) {
  return <AnimatedUsd value={usdFromBase(units)} {...options} />;
}

/** Price from an e8 integer; sub-dollar prices get five decimals, like formatPrice. */
export function PriceFlow({ e8, decimals, prefix = "", className }: { e8: bigint | string; decimals?: number; prefix?: string; className?: string }) {
  const units = BigInt(e8);
  const digits = decimals ?? (units > 0n && units < 100_000_000n ? 5 : 2);
  return <AnimatedNumber value={priceFromE8(units)} format={{ minimumFractionDigits: digits, maximumFractionDigits: digits }} prefix={prefix} className={className} />;
}

export function PctFlow({ value, decimals = 2, signed = false, className }: { value: number; decimals?: number; signed?: boolean; className?: string }) {
  return (
    <AnimatedNumber
      value={Math.abs(value)} format={{ minimumFractionDigits: decimals, maximumFractionDigits: decimals }}
      prefix={signOf(value, signed)} suffix="%" className={className}
    />
  );
}

export function BpsFlow({ bps, signed, className }: { bps: number; signed?: boolean; className?: string }) {
  return <PctFlow value={bps / 100} signed={signed} className={className} />;
}
