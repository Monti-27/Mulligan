import { z } from "zod";
import { Side } from "@mulligan/schemas";
import { formatLeverage, formatUsd, parseUsdInput } from "@/lib/format";

/** Segmented value for "no mulligan". Window options use their on-chain index as a string. */
export const MULLIGAN_OFF = "off";

/** Limits come from the live market and the user's balance; nothing here is hard-coded. */
export interface TicketLimits {
  minCollateral: bigint;
  maxPositionUsd: bigint;
  minLeverageX10: number;
  maxLeverageX10: number;
  windowIndexes: number[];
  /** USDC balance in base units, or null when signed out. */
  balance: bigint | null;
}

export function buildTicketSchema(limits: TicketLimits) {
  return z
    .object({
      side: Side,
      collateral: z.string(),
      leverageX10: z
        .number()
        .int()
        .min(limits.minLeverageX10, `Min leverage ${formatLeverage(limits.minLeverageX10)}`)
        .max(limits.maxLeverageX10, `Max leverage ${formatLeverage(limits.maxLeverageX10)}`),
      mulligan: z.string().refine((v) => v === MULLIGAN_OFF || limits.windowIndexes.includes(Number(v)), "This mulligan window is unavailable"),
    })
    .superRefine((v, ctx) => {
      const issue = (message: string) => ctx.addIssue({ code: "custom", path: ["collateral"], message });
      if (v.collateral.trim() === "") return issue("Enter collateral");
      const collateral = parseUsdInput(v.collateral);
      if (collateral === null) return issue("Enter a valid amount");
      if (collateral < limits.minCollateral) return issue(`Minimum ${formatUsd(limits.minCollateral)}`);
      if (limits.balance !== null && collateral > limits.balance) return issue("Not enough USDC");
      const size = (collateral * BigInt(v.leverageX10)) / 10n;
      if (size > limits.maxPositionUsd) return issue(`Max size ${formatUsd(limits.maxPositionUsd, { decimals: 0 })}`);
    })
    .transform((v) => ({
      side: v.side,
      collateral: String(parseUsdInput(v.collateral) ?? 0n),
      leverageX10: v.leverageX10,
      mulliganWindowIndex: v.mulligan === MULLIGAN_OFF ? null : Number(v.mulligan),
    }));
}

export type TicketSchema = ReturnType<typeof buildTicketSchema>;
export type TicketInput = z.input<TicketSchema>;
export type TicketOutput = z.output<TicketSchema>;
