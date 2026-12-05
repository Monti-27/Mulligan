import { describe, expect, it, vi } from "vitest";
import { createPrivySigner, pickActiveWallet, type LinkedAccountsHolder } from "./privy-signer";

const EMBEDDED = "So11111111111111111111111111111111111111112";
const PHANTOM = "SysvarRent111111111111111111111111111111111";
const STRANGER = "SysvarC1ock11111111111111111111111111111111";

const user = (...accounts: LinkedAccountsHolder["linkedAccounts"]): LinkedAccountsHolder => ({ linkedAccounts: accounts });
const embeddedAccount = { type: "wallet", chainType: "solana", walletClientType: "privy", address: EMBEDDED };
const phantomAccount = { type: "wallet", chainType: "solana", walletClientType: "phantom", address: PHANTOM };
const connected = (...addresses: string[]) => addresses.map((address) => ({ address }));

describe("pickActiveWallet", () => {
  it("prefers the embedded Privy wallet", () => {
    const picked = pickActiveWallet(user(phantomAccount, embeddedAccount), connected(PHANTOM, EMBEDDED));
    expect(picked).toEqual({ wallet: { address: EMBEDDED }, kind: "embedded" });
  });

  it("uses a linked external wallet when there is no embedded one", () => {
    const picked = pickActiveWallet(user({ type: "google_oauth" }, phantomAccount), connected(STRANGER, PHANTOM));
    expect(picked).toEqual({ wallet: { address: PHANTOM }, kind: "external" });
  });

  it("ignores connected wallets the user never linked, and non-Solana accounts", () => {
    const eth = { type: "wallet", chainType: "ethereum", walletClientType: "privy", address: STRANGER };
    expect(pickActiveWallet(user(eth), connected(STRANGER))).toBeNull();
    expect(pickActiveWallet(null, connected(EMBEDDED))).toBeNull();
  });
});

describe("createPrivySigner", () => {
  const fns = () => ({
    signMessage: vi.fn(async () => ({ signature: new Uint8Array([7]) })),
    signTransaction: vi.fn(async () => ({ signedTransaction: new Uint8Array([8]) })),
  });

  it("routes message and transaction signing to Privy with the active wallet and chain", async () => {
    const f = fns();
    const wallet = { address: EMBEDDED };
    const signer = createPrivySigner({ wallet, kind: "embedded" }, f, "solana:devnet");
    expect([signer.wallet, signer.kind]).toEqual([EMBEDDED, "embedded"]);

    await expect(signer.signMessage(new Uint8Array([1]))).resolves.toEqual(new Uint8Array([7]));
    expect(f.signMessage).toHaveBeenCalledWith({ message: new Uint8Array([1]), wallet });
    await expect(signer.signTransaction(new Uint8Array([2]))).resolves.toEqual(new Uint8Array([8]));
    expect(f.signTransaction).toHaveBeenCalledWith({ transaction: new Uint8Array([2]), wallet, chain: "solana:devnet" });
  });

  it("marks external wallets so the data source signs the wire transaction", () => {
    const signer = createPrivySigner({ wallet: { address: PHANTOM }, kind: "external" }, fns(), "solana:devnet");
    expect(signer.kind).toBe("external");
  });
});
