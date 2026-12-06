"use client";

import type { Pool } from "@mulligan/schemas";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useUser } from "@/features/account/hooks/use-account";
import { useLpDeposit, useLpWithdraw, usePool } from "@/features/pool/hooks/use-pool";
import { formatBps, formatUsd } from "@/lib/format";
import { useSession } from "@/lib/session/use-session";
import { LpCard } from "./lp-card";
import { PoolStats } from "./pool-stats";
import { UtilizationMeter } from "./utilization-meter";
import { isLiveMode } from "@/lib/env";
import { PoolParameters } from "./pool-parameters";
import { PageHeader } from "@/components/shell/page-header";

/** LP shares use 6 decimals like USDC; shown as plain units. */
const formatShares = (units: bigint) => (Number(units) / 1e6).toLocaleString("en-US", { maximumFractionDigits: 2 });

const sharesToUsdc = (shares: bigint, pool: Pool) => {
  const supply = BigInt(pool.lpSupply);
  return supply === 0n ? 0n : (shares * BigInt(pool.totalAssets)) / supply;
};

/** USDC the pool can release while staying under its utilization cap (SPEC 3.4 withdraw rule). */
const freeAssets = (pool: Pool) => {
  const total = BigInt(pool.totalAssets);
  const locked = (BigInt(pool.reserved) * 10_000n + BigInt(pool.maxUtilizationBps) - 1n) / BigInt(pool.maxUtilizationBps || 1);
  return total > locked ? total - locked : 0n;
};

export function PoolScreen() {
  const { data: pool } = usePool();
  const { wallet } = useSession();
  const user = useUser(wallet);
  const deposit = useLpDeposit();
  const withdraw = useLpWithdraw();
  const lpBalance = user.data ? BigInt(user.data.lpBalance) : null;
  const usdc = user.data ? BigInt(user.data.usdcBalance) : null;
  const supply = pool ? BigInt(pool.lpSupply) : 0n;
  const myValue = pool && lpBalance !== null ? sharesToUsdc(lpBalance, pool) : null;
  const shareBps = pool && lpBalance !== null && supply > 0n ? Number((lpBalance * 1_000_000n) / supply) / 100 : null;
  const maxShares =
    pool && lpBalance !== null && BigInt(pool.totalAssets) > 0n
      ? (() => {
          const byFree = (freeAssets(pool) * supply) / BigInt(pool.totalAssets);
          return lpBalance < byFree ? lpBalance : byFree;
        })()
      : null;

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col border-border lg:border-x">
      <PageHeader title="Pool">
        LPs take the other side of every trade and sell the mulligan at a markup over its fair cost. Premiums come in up front, refunds go out when traders
        mulligan. Withdrawals stay open while utilization is under the cap.
        {isLiveMode ? null : " In paper mode this is a local pool seeded from the devnet config; only your paper trades move it."}
      </PageHeader>
      <PoolStats pool={pool} />
      <PoolParameters />
      <div className="flex flex-col gap-3 p-4 lg:p-6">
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <UtilizationMeter pool={pool} />
        <Card>
          <CardHeader>
            <CardTitle>Your liquidity</CardTitle>
          </CardHeader>
          <dl className="grid grid-cols-2 gap-4 px-4 pb-4">
            <div className="flex flex-col gap-0.5">
              <dt className="text-[12px] text-muted">Position value</dt>
              <dd className="num text-[20px] font-medium tracking-[-0.02em]">{wallet ? (myValue !== null ? formatUsd(myValue) : <Skeleton className="h-6 w-24" />) : "–"}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[12px] text-muted">Share of pool</dt>
              <dd className="num text-[20px] font-medium tracking-[-0.02em]">{wallet ? (shareBps !== null ? formatBps(Math.round(shareBps * 100) / 100) : <Skeleton className="h-6 w-16" />) : "–"}</dd>
            </div>
            <div className="col-span-2 flex flex-col gap-0.5 border-t border-border pt-3">
              <dt className="text-[12px] text-muted">LP shares</dt>
              <dd className="num text-[13px]">{lpBalance !== null ? formatShares(lpBalance) : "–"}</dd>
            </div>
          </dl>
        </Card>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <LpCard
          title="Deposit"
          unit="USDC"
          max={usdc}
          maxLabel="Wallet"
          cta="Deposit USDC"
          pending={deposit.isPending}
          submit={(amount, opts) => deposit.mutate(amount, opts)}
          successMessage={(a) => `Deposited ${formatUsd(a)}`}
          preview={(a) => (pool && a && supply > 0n ? <>You receive ≈ <span className="num text-text">{formatShares((a * supply) / BigInt(pool.totalAssets))}</span> LP shares</> : "Shares are priced at the pool's current value.")}
          testId="lp-deposit"
        />
        <LpCard
          title="Withdraw"
          unit="Shares"
          max={maxShares}
          maxLabel="Withdrawable"
          cta="Withdraw"
          pending={withdraw.isPending}
          submit={(amount, opts) => withdraw.mutate(amount, opts)}
          successMessage={() => "Withdrawal sent"}
          preview={(a) => (pool && a ? <>You receive ≈ <span className="num text-text">{formatUsd(sharesToUsdc(a, pool))}</span></> : "Limited by the utilization cap.")}
          testId="lp-withdraw"
          formatAmount={formatShares}
        />
      </div>
      </div>
    </div>
  );
}
