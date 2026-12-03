import type { PositionStatus, RejectReason, Side } from "@mulligan/schemas";

/** Byte layout of the Position account (SPEC 3.2) for getProgramAccounts memcmp filters. */

/** 8-byte Anchor discriminator, then `owner: Pubkey`. */
export const POSITION_OWNER_OFFSET = 8;
/** 8 disc + 32 owner + 32 market + 8 nonce + 1 side. */
export const POSITION_STATUS_OFFSET = 81;

/** On-chain PositionStatus order (u8 0..8). Same order as the schema enum. */
const STATUS_ORDER: readonly PositionStatus[] = [
  "pending_open",
  "open",
  "pending_close",
  "pending_mulligan",
  "closed",
  "mulliganed",
  "liquidated",
  "rejected",
  "cancelled",
];

const SIDE_ORDER: readonly Side[] = ["long", "short"];

/** reject_reason u8: 0 none, 1 slippage, 2 size, 3 oi cap, 4 utilization. */
const REJECT_ORDER: readonly RejectReason[] = ["slippage", "size", "oi_cap", "utilization"];

export function statusToByte(status: PositionStatus): number {
  const byte = STATUS_ORDER.indexOf(status);
  if (byte < 0) throw new RangeError(`unknown position status ${status}`);
  return byte;
}

export function byteToStatus(byte: number): PositionStatus {
  const status = STATUS_ORDER[byte];
  if (status === undefined) throw new RangeError(`unknown position status byte ${byte}`);
  return status;
}

export function sideToByte(side: Side): number {
  return SIDE_ORDER.indexOf(side);
}

export function byteToSide(byte: number): Side {
  const side = SIDE_ORDER[byte];
  if (side === undefined) throw new RangeError(`unknown side byte ${byte}`);
  return side;
}

/** Maps the reject_reason byte to the schema enum; 0 means not rejected. */
export function byteToRejectReason(byte: number): RejectReason | null {
  if (byte === 0) return null;
  const reason = REJECT_ORDER[byte - 1];
  if (reason === undefined) throw new RangeError(`unknown reject reason byte ${byte}`);
  return reason;
}
