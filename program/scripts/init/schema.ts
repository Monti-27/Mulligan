import { z } from "zod";

/** Decimal string holding a non-negative integer (USDC base units). */
const amount = z
  .string()
  .regex(/^\d+$/, "expected a decimal integer string")
  .transform((v) => BigInt(v));
const u16 = z.number().int().min(0).max(65_535);
const u32 = z.number().int().min(0).max(4_294_967_295);
const bps = z.number().int().min(0).max(10_000);

const feedId = z
  .string()
  .regex(/^0x[0-9a-fA-F]{64}$/, "expected 0x + 64 hex chars")
  .transform((hex) => Uint8Array.from(Buffer.from(hex.slice(2), "hex")));

export const marketConfigSchema = z
  .object({
    symbol: z.string().min(1).max(8),
    feedId,
    sigmaDailyBps: u32,
    sigmaFloorBps: u32,
    sigmaMaxStepBps: u32,
    maxOiBps: bps,
    maxPositionUsd: amount,
    minCollateral: amount,
    minLeverageX10: u16,
    maxLeverageX10: u16,
    maintenanceBps: bps,
    maxProfitBps: u16,
    mulliganWindowsS: z.array(u32.min(1)).max(4),
  })
  .strict()
  .refine((m) => m.minLeverageX10 <= m.maxLeverageX10, "minLeverageX10 > maxLeverageX10")
  .refine((m) => m.sigmaDailyBps >= m.sigmaFloorBps, "sigmaDailyBps below sigmaFloorBps");

export const deployConfigSchema = z
  .object({
    config: z
      .object({
        openFeeBps: bps,
        closeFeeBps: bps,
        protocolShareBps: bps,
        mulliganMarkupBps: u32,
        maxPriceAgeS: u32.min(1),
        maxFillDelayS: u32.min(1),
        cancelAfterS: u32.min(1),
        maxConfBps: bps.min(1),
        faucetAmount: amount,
        faucetCooldownS: u32,
      })
      .strict(),
    pool: z
      .object({
        maxUtilizationBps: bps.min(1),
        seedLiquidity: amount,
      })
      .strict(),
    markets: z.array(marketConfigSchema).min(1),
  })
  .strict();

export type DeployConfig = z.infer<typeof deployConfigSchema>;
export type MarketConfig = z.infer<typeof marketConfigSchema>;
