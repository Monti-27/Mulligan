"use client";

import NumberFlow, { type Format } from "@number-flow/react";

const USD: Format = { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 };

/** Number that rolls its digits when the value changes (NumberFlow). Display only. */
export function AnimatedNumber({ value, format, className, suffix, prefix }: { value: number; format?: Format; className?: string; suffix?: string; prefix?: string }) {
  return <NumberFlow locales="en-US" value={value} format={format} className={className} suffix={suffix} prefix={prefix} willChange />;
}

export function AnimatedUsd({ value, className, decimals = 2 }: { value: number; className?: string; decimals?: number }) {
  return <NumberFlow locales="en-US" value={value} format={{ ...USD, minimumFractionDigits: decimals, maximumFractionDigits: decimals }} className={className} willChange />;
}
