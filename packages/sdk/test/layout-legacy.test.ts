import { AccountRole, address, getAddressDecoder, type Instruction } from "@solana/kit";
import { PositionStatus } from "@mulligan/schemas";
import { describe, expect, it } from "vitest";
import { PendingKind, PositionStatus as ChainStatus, Side as ChainSide, getPositionEncoder } from "../src/generated/index.js";
import {
  POSITION_OWNER_OFFSET,
  POSITION_STATUS_OFFSET,
  byteToRejectReason,
  byteToSide,
  byteToStatus,
  statusToByte,
} from "../src/layout.js";
import { toLegacyInstruction } from "../src/legacy.js";

describe("layout", () => {
  it("uses the SPEC offsets", () => {
    expect(POSITION_OWNER_OFFSET).toBe(8);
    expect(POSITION_STATUS_OFFSET).toBe(8 + 32 + 32 + 8 + 1);
  });

  it("matches the byte layout of the IDL's Position account", () => {
    const owner = address("So11111111111111111111111111111111111111112");
    const zero = 0n;
    const bytes = getPositionEncoder().encode({
      owner,
      market: address("SysvarRent111111111111111111111111111111111"),
      nonce: 3n,
      side: ChainSide.Short,
      status: ChainStatus.PendingMulligan,
      collateral: zero,
      sizeUsd: zero,
      entryPrice: zero,
      openedAt: zero,
      mulliganWindowIndex: 255,
      mulliganUntil: zero,
      mulliganPremium: zero,
      mulliganCap: zero,
      reserved: zero,
      pending: PendingKind.Mulligan,
      requestedAt: zero,
      acceptablePrice: zero,
      escrow: zero,
      exitPrice: zero,
      pnl: zero,
      refund: zero,
      feesPaid: zero,
      closedAt: zero,
      rejectReason: 0,
      bump: 254,
    });
    expect(getAddressDecoder().decode(bytes.slice(POSITION_OWNER_OFFSET, POSITION_OWNER_OFFSET + 32))).toBe(owner);
    expect(bytes[POSITION_STATUS_OFFSET]).toBe(statusToByte("pending_mulligan"));
    expect(byteToSide(bytes[POSITION_STATUS_OFFSET - 1]!)).toBe("short");
  });

  it("maps every status to its on-chain byte and back", () => {
    PositionStatus.options.forEach((status, byte) => {
      expect(statusToByte(status)).toBe(byte);
      expect(byteToStatus(byte)).toBe(status);
    });
    expect(statusToByte("pending_mulligan")).toBe(ChainStatus.PendingMulligan);
    expect(statusToByte("cancelled")).toBe(ChainStatus.Cancelled);
    expect(statusToByte("cancelled")).toBe(8);
    expect(() => byteToStatus(9)).toThrow(RangeError);
  });

  it("maps side and reject reason bytes", () => {
    expect([byteToSide(0), byteToSide(1)]).toEqual(["long", "short"]);
    expect([0, 1, 2, 3, 4].map(byteToRejectReason)).toEqual([null, "slippage", "size", "oi_cap", "utilization"]);
    expect(() => byteToRejectReason(5)).toThrow(RangeError);
  });
});

describe("toLegacyInstruction", () => {
  const program = address("Pyth111111111111111111111111111111111111111");
  const keys = [
    address("SysvarRent111111111111111111111111111111111"),
    address("SysvarC1ock11111111111111111111111111111111"),
    address("11111111111111111111111111111111"),
    address("So11111111111111111111111111111111111111112"),
  ];

  it("copies program, data and account flags from Kit roles", () => {
    const instruction: Instruction = {
      programAddress: program,
      accounts: [
        { address: keys[0]!, role: AccountRole.READONLY },
        { address: keys[1]!, role: AccountRole.WRITABLE },
        { address: keys[2]!, role: AccountRole.READONLY_SIGNER },
        { address: keys[3]!, role: AccountRole.WRITABLE_SIGNER },
      ],
      data: new Uint8Array([7, 8, 9]),
    };
    const legacy = toLegacyInstruction(instruction);
    expect(legacy.programId.toBase58()).toBe(program);
    expect([...legacy.data]).toEqual([7, 8, 9]);
    expect(legacy.keys.map((k) => [k.pubkey.toBase58(), k.isSigner, k.isWritable])).toEqual([
      [keys[0], false, false],
      [keys[1], false, true],
      [keys[2], true, false],
      [keys[3], true, true],
    ]);
  });

  it("handles instructions without accounts or data", () => {
    const legacy = toLegacyInstruction({ programAddress: program });
    expect(legacy.keys).toEqual([]);
    expect(legacy.data.length).toBe(0);
  });
});
