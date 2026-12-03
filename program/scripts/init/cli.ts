import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { address, type Address } from "@solana/kit";
import { z } from "zod";

import { deployConfigSchema, type DeployConfig } from "./schema.js";

export interface InitOptions {
  rpcUrl: string;
  wsUrl: string;
  adminKeypairPath: string;
  rentPayerKeypairPath: string;
  executor: Address;
  /** Existing USDC mint; when absent the program's test mint is created and used. */
  usdcMint: Address | null;
  dryRun: boolean;
  deploy: DeployConfig;
}

const USAGE = `Usage: pnpm --filter @mulligan/program init:chain -- [options]

  --rpc <url>                  RPC URL                     (env MULLIGAN_RPC_URL)
  --ws <url>                   WebSocket URL, default from --rpc (env MULLIGAN_WS_URL)
  --admin-keypair <path>       admin keypair JSON          (env MULLIGAN_ADMIN_KEYPAIR)
  --rent-payer-keypair <path>  rent payer keypair JSON     (env MULLIGAN_RENT_PAYER_KEYPAIR)
  --executor <pubkey>          executor address            (env MULLIGAN_EXECUTOR)
  --usdc-mint <pubkey>         use this USDC mint instead of the devnet test mint (env MULLIGAN_USDC_MINT)
  --config <path>              parameters JSON, default config/devnet.json (env MULLIGAN_INIT_CONFIG)
  --dry-run                    print the plan, send nothing
`;

const optionsSchema = z.object({
  rpc: z.url(),
  ws: z.url().optional(),
  adminKeypair: z.string().min(1),
  rentPayerKeypair: z.string().min(1),
  executor: z.string().min(32),
  usdcMint: z.string().min(32).optional(),
  config: z.string().min(1),
});

function wsFromRpc(rpcUrl: string): string {
  const url = new URL(rpcUrl);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.toString();
}

export function parseCli(argv: readonly string[], env: NodeJS.ProcessEnv): InitOptions {
  const { values } = parseArgs({
    args: [...argv],
    options: {
      rpc: { type: "string" },
      ws: { type: "string" },
      "admin-keypair": { type: "string" },
      "rent-payer-keypair": { type: "string" },
      executor: { type: "string" },
      "usdc-mint": { type: "string" },
      config: { type: "string" },
      "dry-run": { type: "boolean", default: false },
      help: { type: "boolean", default: false },
    },
    allowPositionals: false,
  });
  if (values.help) {
    process.stdout.write(USAGE);
    process.exit(0);
  }
  const scriptDir = dirname(fileURLToPath(import.meta.url));
  const parsed = optionsSchema.safeParse({
    rpc: values.rpc ?? env.MULLIGAN_RPC_URL,
    ws: values.ws ?? env.MULLIGAN_WS_URL,
    adminKeypair: values["admin-keypair"] ?? env.MULLIGAN_ADMIN_KEYPAIR,
    rentPayerKeypair: values["rent-payer-keypair"] ?? env.MULLIGAN_RENT_PAYER_KEYPAIR,
    executor: values.executor ?? env.MULLIGAN_EXECUTOR,
    usdcMint: values["usdc-mint"] ?? env.MULLIGAN_USDC_MINT,
    config: values.config ?? env.MULLIGAN_INIT_CONFIG ?? resolve(scriptDir, "../../config/devnet.json"),
  });
  if (!parsed.success) {
    process.stderr.write(`${z.prettifyError(parsed.error)}\n\n${USAGE}`);
    process.exit(2);
  }
  const o = parsed.data;
  const deploy = deployConfigSchema.parse(JSON.parse(readFileSync(o.config, "utf8")));
  return {
    rpcUrl: o.rpc,
    wsUrl: o.ws ?? wsFromRpc(o.rpc),
    adminKeypairPath: o.adminKeypair,
    rentPayerKeypairPath: o.rentPayerKeypair,
    executor: address(o.executor),
    usdcMint: o.usdcMint ? address(o.usdcMint) : null,
    dryRun: values["dry-run"] ?? false,
    deploy,
  };
}
