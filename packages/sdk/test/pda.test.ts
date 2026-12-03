import { address, getAddressDecoder } from "@solana/kit";
import { PublicKey } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import * as generated from "../src/generated/index.js";
import {
  findConfigPda,
  findLpMintPda,
  findMarketPda,
  findMintAuthorityPda,
  findPoolPda,
  findPositionPda,
  findTestUsdcMintPda,
  findUserPda,
  findVaultPda,
} from "../src/pda.js";

const OWNER = address("So11111111111111111111111111111111111111112");
const PROGRAM = new PublicKey(generated.MULLIGAN_PROGRAM_ADDRESS);

/** Independent derivation with web3.js (a different PDA implementation). */
function legacyPda(...seeds: (string | Uint8Array)[]): string {
  const buffers = seeds.map((s) => (typeof s === "string" ? Buffer.from(s, "utf8") : Buffer.from(s)));
  return PublicKey.findProgramAddressSync(buffers, PROGRAM)[0].toBase58();
}

const u64le = (n: bigint) => {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(n);
  return b;
};

describe("PDAs (SPEC 3.1 seeds)", () => {
  it.each([
    ["config", findConfigPda],
    ["pool", findPoolPda],
    ["vault", findVaultPda],
    ["lp_mint", findLpMintPda],
    ["test_usdc", findTestUsdcMintPda],
    ["mint_authority", findMintAuthorityPda],
  ] as const)("derives %s from its constant seed", async (seed, find) => {
    const [pda] = await find();
    expect(pda).toBe(legacyPda(seed));
    expect((await find())[0]).toBe(pda);
  });

  it("derives market, user and position PDAs", async () => {
    expect((await findMarketPda("SOL"))[0]).toBe(legacyPda("market", "SOL"));
    expect((await findUserPda(OWNER))[0]).toBe(legacyPda("user", new PublicKey(OWNER).toBytes()));
    expect((await findPositionPda(OWNER, 7n))[0]).toBe(legacyPda("position", new PublicKey(OWNER).toBytes(), u64le(7n)));
    expect((await findPositionPda(OWNER, 7))[0]).toBe((await findPositionPda(OWNER, 7n))[0]);
    expect((await findPositionPda(OWNER, 8n))[0]).not.toBe((await findPositionPda(OWNER, 7n))[0]);
  });

  it("agrees with the Codama finders generated from the IDL", async () => {
    expect((await findConfigPda())[0]).toBe((await generated.findConfigPda())[0]);
    expect((await findMarketPda("SOL"))[0]).toBe((await generated.findMarketPda({ symbol: "SOL" }))[0]);
    expect((await findUserPda(OWNER))[0]).toBe((await generated.findUserAccountPda({ owner: OWNER }))[0]);
  });

  it("honours an explicit program address", async () => {
    const other = getAddressDecoder().decode(new Uint8Array(32).fill(7));
    expect((await findConfigPda({ programAddress: other }))[0]).not.toBe((await findConfigPda())[0]);
  });

  it("rejects symbols outside 1..=8 bytes", async () => {
    await expect(findMarketPda("")).rejects.toThrow(RangeError);
    await expect(findMarketPda("TOOLONGSYM")).rejects.toThrow(RangeError);
  });
});
