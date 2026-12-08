"use client";

import { AnimatedNumber, BpsFlow, UsdFlow } from "@/components/ui/animated-number";
import type { Pool } from "@mulligan/schemas";
import { TradingGuide } from "@/features/guide/trading-guide";
import { useRef, useState } from "react";
import { ChevronDown, Dashboard, Invoice, Shield, Wallet } from "@/components/ui/icons";
import { TokenIcon } from "@/components/ui/token-icon";
import { ASSETS } from "@/lib/markets/registry";
import { useUser } from "@/features/account/hooks/use-account";
import { useLpDeposit, useLpWithdraw, usePool } from "@/features/pool/hooks/use-pool";
import { formatUsd } from "@/lib/format";
import { useSession } from "@/lib/session/use-session";
import { LpCard } from "./lp-card";
import { PoolAccounting, PoolStats } from "./pool-stats";
import { UtilizationMeter } from "./utilization-meter";
import { isLiveMode } from "@/lib/env";
import { PoolParameters } from "./pool-parameters";
import "./pool.css";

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
  const { data: pool, isError, refetch } = usePool();
  const rules = useRef<HTMLDetailsElement>(null);
  const [mode, setMode] = useState<"deposit" | "withdraw">("deposit");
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
    <div className="pool-dashboard">
      <aside className="pool-rail" aria-label="Pool navigation">
        <div className="pool-rail-title"><TokenIcon asset={ASSETS.USDC} size={30} /><strong>USDC pool</strong></div>
        <nav aria-label="On this page">
          <a href="#pool-overview"><Dashboard size={16} />Overview</a>
          <a href="#pool-accounting"><Invoice size={16} />Pool accounting</a>
          <a href="#pool-position"><Wallet size={16} />Your position</a>
          <a href="#pool-rules" onClick={() => { if (rules.current) rules.current.open = true; }}><Shield size={16} />Pool rules</a>
        </nav>
        <TradingGuide className="pool-guide" />
      </aside>
      <div className="pool-content">
        <header id="pool-overview" className="pool-heading">
          <h1>Liquidity pool</h1>
          <TradingGuide className="pool-mobile-guide" />
          <p>{isLiveMode ? "This shared pool backs trades on Solana devnet. Liquidity providers earn fees and premiums, and cover trader payouts." : "This paper pool runs in your browser. Your simulated trades and deposits affect only this pool."}</p>
        </header>
        {isError && <p role="status" className="pool-error">Pool data is unavailable. <button onClick={() => void refetch()}>Retry</button></p>}
        <div className="pool-grid">
          <div className="pool-main">
            <PoolStats pool={pool} />
            <PoolAccounting pool={pool} />
            <details ref={rules} id="pool-rules" className="pool-surface pool-rules">
              <summary>Fees and pool rules <ChevronDown size={16} /></summary>
              <PoolParameters />
            </details>
          </div>
          <div className="pool-side">
            <section id="pool-position" className="pool-surface pool-wallet">
              <div className="pool-wallet-head">
                <div><h2>Your liquidity</h2><strong>{wallet ? (myValue === null ? "—" : <UsdFlow units={myValue} />) : "Wallet disconnected"}</strong></div>
                <span className="pool-token"><TokenIcon asset={ASSETS.USDC} size={48} /></span>
              </div>
              {wallet && <dl className="pool-personal">
                <div><dt>LP shares</dt><dd>{lpBalance === null ? "—" : <AnimatedNumber value={Number(lpBalance) / 1e6} format={{ maximumFractionDigits: 2 }} />}</dd></div>
                <div><dt>Pool ownership</dt><dd>{shareBps === null ? "—" : <BpsFlow bps={shareBps} />}</dd></div>
              </dl>}
              <div role="group" aria-label="Liquidity action" className="pool-switch">
                <button aria-pressed={mode === "deposit"} onClick={() => setMode("deposit")}>Deposit</button>
                <button aria-pressed={mode === "withdraw"} onClick={() => setMode("withdraw")}>Withdraw</button>
              </div>
              {mode === "deposit" ? <LpCard key="deposit"
                title="Deposit"
                unit="USDC"
                max={usdc}
                maxLabel="Wallet"
                cta="Deposit USDC"
                pending={deposit.isPending}
                submit={(amount, opts) => deposit.mutate(amount, opts)}
                successMessage={(a) => `Deposited ${formatUsd(a)}`}
                preview={(a) => (pool && a && supply > 0n && BigInt(pool.totalAssets) > 0n ? <>You receive ≈ <span className="num text-text">{formatShares((a * supply) / BigInt(pool.totalAssets))}</span> LP shares</> : "Shares are priced at the pool's current value.")}
                testId="lp-deposit"
              /> : <LpCard key="withdraw"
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
              />}
            </section>
            <UtilizationMeter pool={pool} />
          </div>
        </div>
      </div>
    </div>
  );
}
