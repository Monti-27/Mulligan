import { z } from "zod";

/** Unsigned integer amount in base units, serialized as a decimal string (u64 safe). */
export const BaseUnits = z
  .string()
  .regex(/^\d+$/, "must be a non-negative integer string")
  .max(20);
export type BaseUnits = z.infer<typeof BaseUnits>;

/** Signed integer amount in base units, serialized as a decimal string (i64 safe). */
export const SignedBaseUnits = z
  .string()
  .regex(/^-?\d+$/, "must be an integer string")
  .max(21);
export type SignedBaseUnits = z.infer<typeof SignedBaseUnits>;

/** Price with 8 decimals, serialized as a decimal string. */
export const PriceE8 = BaseUnits;
export type PriceE8 = z.infer<typeof PriceE8>;

/** Base58 Solana address (32-44 chars). */
export const Address = z
  .string()
  .regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/, "must be a base58 address");
export type Address = z.infer<typeof Address>;

/** Base58 transaction signature. */
export const TxSignature = z
  .string()
  .regex(/^[1-9A-HJ-NP-Za-km-z]{64,90}$/, "must be a base58 signature");
export type TxSignature = z.infer<typeof TxSignature>;

/** Standard base64 string. */
export const Base64 = z
  .string()
  .regex(/^[A-Za-z0-9+/]+={0,2}$/, "must be base64");
export type Base64 = z.infer<typeof Base64>;

/** Unix time in seconds. */
export const UnixSeconds = z.number().int().nonnegative();
export type UnixSeconds = z.infer<typeof UnixSeconds>;

/** Market symbol, 1-8 uppercase alphanumerics. */
export const MarketSymbol = z.string().regex(/^[A-Z0-9]{1,8}$/);
export type MarketSymbol = z.infer<typeof MarketSymbol>;

/** Basis points. */
export const Bps = z.number().int().nonnegative().max(1_000_000);
export type Bps = z.infer<typeof Bps>;

/** Leverage scaled by 10 (20 = 2.0x). */
export const LeverageX10 = z.number().int().positive().max(10_000);
export type LeverageX10 = z.infer<typeof LeverageX10>;
