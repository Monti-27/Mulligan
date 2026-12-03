/**
 * Idempotent chain setup for Mulligan: test mint (devnet), config + pool, markets, pool seed.
 * Reads parameters from program/config/devnet.json; keys and RPC come from args or env.
 * Run `pnpm --filter @mulligan/program init:chain -- --help` for options.
 */
import { loadKeypair, connect } from "./init/chain.js";
import { parseCli } from "./init/cli.js";
import { ensureConfig, ensureMarkets, ensureMint, seedPool, type Actors } from "./init/steps.js";

async function main(): Promise<void> {
  const options = parseCli(process.argv.slice(2), process.env);
  const chain = connect(options.rpcUrl, options.wsUrl, options.dryRun);
  const actors: Actors = {
    admin: await loadKeypair(options.adminKeypairPath),
    rentPayer: await loadKeypair(options.rentPayerKeypairPath),
    executor: options.executor,
  };
  console.log(`admin ${actors.admin.address}, rent payer ${actors.rentPayer.address}, executor ${actors.executor}`);

  const usdcMint = await ensureMint(chain, actors, options.usdcMint);
  await ensureConfig(chain, actors, options.deploy, usdcMint);
  await ensureMarkets(chain, actors, options.deploy);
  await seedPool(chain, actors, options.deploy, usdcMint, options.usdcMint === null);
  console.log("init complete");
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
