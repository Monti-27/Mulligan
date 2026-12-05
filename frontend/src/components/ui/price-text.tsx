import { cn } from "./cn";

const formatters = new Map<number, Intl.NumberFormat>();
function formatter(decimals: number): Intl.NumberFormat {
  let f = formatters.get(decimals);
  if (!f) {
    f = new Intl.NumberFormat("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    formatters.set(decimals, f);
  }
  return f;
}

/**
 * Display price with dimmed decimals ("$72.04" with ".04" muted). Display only: pass a float
 * that came from a formatted on-chain or feed value, never use this for money math.
 */
export function PriceText({
  value,
  decimals = 2,
  prefix = "$",
  dimDecimals = true,
  className,
}: {
  value: number | null;
  decimals?: number;
  prefix?: string;
  dimDecimals?: boolean;
  className?: string;
}) {
  if (value === null || !Number.isFinite(value)) return <span className={cn("num text-faint", className)}>–</span>;
  const text = formatter(decimals).format(Math.abs(value));
  const [whole, frac] = text.split(".");
  return (
    <span className={cn("num", className)}>
      {value < 0 ? "−" : ""}
      {prefix}
      {whole}
      {frac !== undefined ? <span className={dimDecimals ? "opacity-45" : undefined}>.{frac}</span> : null}
    </span>
  );
}
