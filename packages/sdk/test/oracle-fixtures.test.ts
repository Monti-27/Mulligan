import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  closePayout,
  feeFor,
  isLiquidatable,
  maxMulliganPremium,
  pnlFor,
  sizeUsd,
  sqrtDayFraction1e6,
  mulliganPayout,
  mulliganPremium,
} from "../src/pricing.js";

/** Cases produced by an independent Python big-int implementation of SPEC 3.4. */
interface OracleCase {
  collateral: string;
  leverageX10: number;
  sigmaDailyBps: number;
  windowSeconds: number;
  mulliganMarkupBps: number;
  sigmaMaxStepBps: number;
  side: "long" | "short";
  entryE8: string;
  exitE8: string;
  openFeeBps: number;
  closeFeeBps: number;
  maxProfitBps: number;
  maintenanceBps: number;
  expected: Record<string, string | boolean>;
}

const { cases } = JSON.parse(
  readFileSync(new URL("./fixtures/oracle-pricing.json", import.meta.url), "utf8"),
) as { cases: OracleCase[] };

describe("python oracle fixtures", () => {
  it.each(cases.map((c, i) => [i, c] as const))("case %i", (_, c) => {
    const collateral = BigInt(c.collateral);
    const size = sizeUsd(collateral, c.leverageX10);
    const sqrt = sqrtDayFraction1e6(c.windowSeconds);
    const premiumInput = { size, sigmaDailyBps: c.sigmaDailyBps, sqrtDayFraction1e6: sqrt, mulliganMarkupBps: c.mulliganMarkupBps };
    const pnl = pnlFor(c.side, size, BigInt(c.entryE8), BigInt(c.exitE8));
    const pnlCapped = pnlFor(c.side, size, BigInt(c.entryE8), BigInt(c.exitE8), c.maxProfitBps);
    const closeFee = feeFor(size, c.closeFeeBps);
    const mulligan = mulliganPayout({ collateral, pnl: pnlCapped, mulliganCap: collateral, closeFee });

    expect({
      sizeUsd: String(size),
      openFee: String(feeFor(size, c.openFeeBps)),
      closeFee: String(closeFee),
      sqrtDayFraction1e6: String(sqrt),
      mulliganPremium: String(mulliganPremium(premiumInput)),
      maxMulliganPremium: String(maxMulliganPremium({ ...premiumInput, sigmaMaxStepBps: c.sigmaMaxStepBps })),
      pnl: String(pnl),
      pnlCapped: String(pnlCapped),
      mulliganRefund: String(mulligan.refund),
      mulliganPayout: String(mulligan.payout),
      closePayout: String(closePayout({ collateral, pnl: pnlCapped, closeFee })),
      liquidatable: isLiquidatable({ collateral, size, pnl: pnlCapped, closeFeeBps: c.closeFeeBps, maintenanceBps: c.maintenanceBps }),
    }).toEqual(c.expected);
  });
});
