import assert from "node:assert/strict";
import { test } from "node:test";
import { createNoopSigner } from "@solana/kit";
import { findTestUsdcMintPda, getFaucetInstructionAsync, parseFaucetInstruction } from "@mulligan/sdk";
import { findAssociatedTokenAddress } from "../scripts/init/chain.js";

test("the pool seed spends from the account credited by the faucet", async () => {
  const owner = createNoopSigner("9qD4gVeQuFT7oBXWvGJ5Kj7y8yGFowAaou7GoPtNCTU8");
  const [mint] = await findTestUsdcMintPda();
  const faucet = await getFaucetInstructionAsync({ owner, rentPayer: owner });
  const { accounts } = parseFaucetInstruction(faucet);
  assert.equal(await findAssociatedTokenAddress(owner.address, mint), accounts.ownerUsdc.address);
});
