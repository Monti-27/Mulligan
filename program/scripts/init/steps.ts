import type { Address, Instruction, KeyPairSigner } from "@solana/kit";
import {
  fetchMaybeConfig,
  fetchMaybeMarket,
  fetchMaybePool,
  findConfigPda,
  findMarketPda,
  findPoolPda,
  findTestUsdcMintPda,
  getCreateMarketInstructionAsync,
  getCreateTestMintInstructionAsync,
  getFaucetInstructionAsync,
  getInitializeInstructionAsync,
  getLpDepositInstructionAsync,
  getUpdateConfigInstructionAsync,
  getUpdateMarketInstructionAsync,
  sqrtDayFraction1e6,
  type Config,
  type Market,
} from "@mulligan/sdk";

import { accountExists, findAssociatedTokenAddress, tokenBalance, type Chain } from "./chain.js";
import type { DeployConfig, MarketConfig } from "./schema.js";

export interface Actors {
  admin: KeyPairSigner;
  rentPayer: KeyPairSigner;
  executor: Address;
}

type Changes<T> = { [K in keyof T]: T[K] | null };

/** `value` when it differs from `current`, else `null` (None in the instruction). */
function diff<T>(current: T, value: T): T | null {
  return current === value ? null : value;
}

function bytesEqual(a: ArrayLike<number>, b: ArrayLike<number>): boolean {
  return a.length === b.length && Array.from(a).every((v, i) => v === b[i]);
}

/** Returns the USDC mint, creating the devnet test mint if none was given. */
export async function ensureMint(chain: Chain, actors: Actors, given: Address | null): Promise<Address> {
  if (given) return given;
  const [testMint] = await findTestUsdcMintPda();
  if (await accountExists(chain.rpc, testMint)) {
    console.log(`test mint ${testMint} exists`);
    return testMint;
  }
  const ix = await getCreateTestMintInstructionAsync({ admin: actors.admin });
  await chain.send("create_test_mint", actors.admin, [ix]);
  return testMint;
}

function desiredConfig(deploy: DeployConfig, actors: Actors) {
  const c = deploy.config;
  return {
    executor: actors.executor,
    rentPayer: actors.rentPayer.address,
    openFeeBps: c.openFeeBps,
    closeFeeBps: c.closeFeeBps,
    protocolShareBps: c.protocolShareBps,
    mulliganMarkupBps: c.mulliganMarkupBps,
    maxPriceAgeS: c.maxPriceAgeS,
    maxFillDelayS: c.maxFillDelayS,
    cancelAfterS: c.cancelAfterS,
    maxConfBps: c.maxConfBps,
    faucetAmount: c.faucetAmount,
    faucetCooldownS: c.faucetCooldownS,
    maxUtilizationBps: deploy.pool.maxUtilizationBps,
  };
}

type DesiredConfig = ReturnType<typeof desiredConfig>;

function configChanges(current: Config, maxUtilizationBps: number, want: DesiredConfig): Changes<DesiredConfig> {
  return {
    executor: diff(current.executor, want.executor),
    rentPayer: diff(current.rentPayer, want.rentPayer),
    openFeeBps: diff(current.openFeeBps, want.openFeeBps),
    closeFeeBps: diff(current.closeFeeBps, want.closeFeeBps),
    protocolShareBps: diff(current.protocolShareBps, want.protocolShareBps),
    mulliganMarkupBps: diff(current.mulliganMarkupBps, want.mulliganMarkupBps),
    maxPriceAgeS: diff(current.maxPriceAgeS, want.maxPriceAgeS),
    maxFillDelayS: diff(current.maxFillDelayS, want.maxFillDelayS),
    cancelAfterS: diff(current.cancelAfterS, want.cancelAfterS),
    maxConfBps: diff(current.maxConfBps, want.maxConfBps),
    faucetAmount: diff(current.faucetAmount, want.faucetAmount),
    faucetCooldownS: diff(current.faucetCooldownS, want.faucetCooldownS),
    maxUtilizationBps: diff(maxUtilizationBps, want.maxUtilizationBps),
  };
}

/** Initializes config + pool, or updates only the fields that differ. */
export async function ensureConfig(chain: Chain, actors: Actors, deploy: DeployConfig, usdcMint: Address): Promise<void> {
  const [configPda] = await findConfigPda();
  const [poolPda] = await findPoolPda();
  const want = desiredConfig(deploy, actors);
  const config = await fetchMaybeConfig(chain.rpc, configPda);
  if (!config.exists) {
    const ix = await getInitializeInstructionAsync({ admin: actors.admin, usdcMint, ...want });
    await chain.send("initialize", actors.admin, [ix]);
    return;
  }
  if (config.data.usdcMint !== usdcMint) {
    throw new Error(`config.usdc_mint is ${config.data.usdcMint}, expected ${usdcMint}; it cannot change`);
  }
  if (config.data.admin !== actors.admin.address) {
    throw new Error(`config.admin is ${config.data.admin}, not the given admin keypair`);
  }
  const pool = await fetchMaybePool(chain.rpc, poolPda);
  const currentUtil = pool.exists ? pool.data.maxUtilizationBps : want.maxUtilizationBps;
  const changes = configChanges(config.data, currentUtil, want);
  if (Object.values(changes).every((v) => v === null)) {
    console.log("config up to date");
    return;
  }
  const ix = await getUpdateConfigInstructionAsync({ admin: actors.admin, ...changes, paused: null });
  await chain.send("update_config", actors.admin, [ix]);
}

function windowArgs(m: MarketConfig) {
  return m.mulliganWindowsS.map((seconds) => ({
    seconds,
    sqrtDayFraction1e6: Number(sqrtDayFraction1e6(seconds)),
  }));
}

function windowsMatch(current: Market, m: MarketConfig): boolean {
  const want = windowArgs(m);
  const enabled = current.mulliganWindows.filter((w) => w.enabled);
  return (
    enabled.length === want.length &&
    want.every((w, i) => enabled[i]?.seconds === w.seconds && enabled[i]?.sqrtDayFraction1e6 === w.sqrtDayFraction1e6)
  );
}

function marketChanges(current: Market, m: MarketConfig) {
  return {
    feedId: bytesEqual(current.feedId, m.feedId) ? null : m.feedId,
    // sigma_daily_bps is live (set_sigma); it is only written when the market is created.
    sigmaDailyBps: null,
    sigmaFloorBps: diff(current.sigmaFloorBps, m.sigmaFloorBps),
    sigmaMaxStepBps: diff(current.sigmaMaxStepBps, m.sigmaMaxStepBps),
    maxOiBps: diff(current.maxOiBps, m.maxOiBps),
    maxPositionUsd: diff(current.maxPositionUsd, m.maxPositionUsd),
    minCollateral: diff(current.minCollateral, m.minCollateral),
    minLeverageX10: diff(current.minLeverageX10, m.minLeverageX10),
    maxLeverageX10: diff(current.maxLeverageX10, m.maxLeverageX10),
    maintenanceBps: diff(current.maintenanceBps, m.maintenanceBps),
    maxProfitBps: diff(current.maxProfitBps, m.maxProfitBps),
    mulliganWindows: windowsMatch(current, m) ? null : windowArgs(m),
  };
}

/** Creates each market, or updates only the fields that differ. */
export async function ensureMarkets(chain: Chain, actors: Actors, deploy: DeployConfig): Promise<void> {
  for (const m of deploy.markets) {
    const [marketPda] = await findMarketPda(m.symbol);
    const market = await fetchMaybeMarket(chain.rpc, marketPda);
    if (!market.exists) {
      const ix = await getCreateMarketInstructionAsync({
        admin: actors.admin,
        market: marketPda,
        symbol: m.symbol,
        feedId: m.feedId,
        sigmaDailyBps: m.sigmaDailyBps,
        sigmaFloorBps: m.sigmaFloorBps,
        sigmaMaxStepBps: m.sigmaMaxStepBps,
        maxOiBps: m.maxOiBps,
        maxPositionUsd: m.maxPositionUsd,
        minCollateral: m.minCollateral,
        minLeverageX10: m.minLeverageX10,
        maxLeverageX10: m.maxLeverageX10,
        maintenanceBps: m.maintenanceBps,
        maxProfitBps: m.maxProfitBps,
        mulliganWindows: windowArgs(m),
      });
      await chain.send(`create_market ${m.symbol}`, actors.admin, [ix]);
      continue;
    }
    const changes = marketChanges(market.data, m);
    if (Object.values(changes).every((v) => v === null)) {
      console.log(`market ${m.symbol} up to date`);
      continue;
    }
    const ix = await getUpdateMarketInstructionAsync({ admin: actors.admin, market: marketPda, symbol: m.symbol, ...changes });
    await chain.send(`update_market ${m.symbol}`, actors.admin, [ix]);
  }
}

/**
 * Mints `amount` test USDC to the admin through the faucet: raises faucet_amount and
 * clears the cooldown for one call, then restores both (the faucet is the only mint path).
 */
async function faucetToAdmin(chain: Chain, actors: Actors, deploy: DeployConfig, amount: bigint): Promise<Instruction[]> {
  const none = {
    executor: null, rentPayer: null, openFeeBps: null, closeFeeBps: null, protocolShareBps: null,
    mulliganMarkupBps: null, maxPriceAgeS: null, maxFillDelayS: null, cancelAfterS: null, maxConfBps: null,
    maxUtilizationBps: null, paused: null,
  };
  const raise = await getUpdateConfigInstructionAsync({ admin: actors.admin, ...none, faucetAmount: amount, faucetCooldownS: 0 });
  const faucet = await getFaucetInstructionAsync({ owner: actors.admin, rentPayer: actors.rentPayer });
  const restore = await getUpdateConfigInstructionAsync({
    admin: actors.admin,
    ...none,
    faucetAmount: deploy.config.faucetAmount,
    faucetCooldownS: deploy.config.faucetCooldownS,
  });
  return [raise, faucet, restore];
}

/** Tops the pool up to `seedLiquidity` with an admin LP deposit. */
export async function seedPool(chain: Chain, actors: Actors, deploy: DeployConfig, usdcMint: Address, testMint: boolean): Promise<void> {
  const [poolPda] = await findPoolPda();
  const pool = await fetchMaybePool(chain.rpc, poolPda);
  const current = pool.exists ? pool.data.totalAssets : 0n;
  const target = deploy.pool.seedLiquidity;
  if (current >= target) {
    console.log(`pool holds ${current}, seed target ${target} met`);
    return;
  }
  const amount = target - current;
  const adminUsdc = await findAssociatedTokenAddress(actors.admin.address, usdcMint);
  const balance = await tokenBalance(chain.rpc, adminUsdc);
  const instructions: Instruction[] = [];
  if (balance < amount) {
    if (!testMint) {
      throw new Error(`admin USDC ${adminUsdc} holds ${balance}, seeding needs ${amount}`);
    }
    instructions.push(...(await faucetToAdmin(chain, actors, deploy, amount - balance)));
  }
  instructions.push(
    await getLpDepositInstructionAsync({
      owner: actors.admin,
      rentPayer: actors.rentPayer,
      ownerUsdc: adminUsdc,
      amount,
    }),
  );
  await chain.send(`seed pool with ${amount}`, actors.admin, instructions);
}
