import type { PublicConfig } from "@mulligan/schemas";
import raw from "@mulligan/program/config/devnet.json";
import { z } from "zod";

/**
 * The devnet deployment config (program/config/devnet.json): the same file the init script
 * writes on chain. Paper mode reads every protocol parameter from here, so fees, leverage,
 * windows and pool limits always match what the program enforces.
 */
const units = z.string().regex(/^\d+$/);
const Deployment = z.object({
  config: z.object({
    openFeeBps: z.number().int(),
    closeFeeBps: z.number().int(),
    protocolShareBps: z.number().int(),
    mulliganMarkupBps: z.number().int(),
    maxPriceAgeS: z.number().int(),
    maxFillDelayS: z.number().int(),
    cancelAfterS: z.number().int(),
    maxConfBps: z.number().int(),
    faucetAmount: units,
    faucetCooldownS: z.number().int(),
  }),
  pool: z.object({ maxUtilizationBps: z.number().int(), seedLiquidity: units }),
  markets: z.array(
    z.object({
      symbol: z.string(),
      feedId: z.string(),
      sigmaDailyBps: z.number().int(),
      sigmaFloorBps: z.number().int(),
      sigmaMaxStepBps: z.number().int(),
      maxOiBps: z.number().int(),
      maxPositionUsd: units,
      minCollateral: units,
      minLeverageX10: z.number().int(),
      maxLeverageX10: z.number().int(),
      maintenanceBps: z.number().int(),
      maxProfitBps: z.number().int(),
      mulliganWindowsS: z.array(z.number().int().positive()),
    }),
  ),
});

export const deployment = Deployment.parse(raw);
export type DeploymentMarket = (typeof deployment.markets)[number];

export const paperConfig: PublicConfig = { ...deployment.config, paused: false };

export function deploymentMarket(symbol: string): DeploymentMarket | undefined {
  return deployment.markets.find((m) => m.symbol === symbol);
}
