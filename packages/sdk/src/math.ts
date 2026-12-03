/**
 * Browser-safe subset of the SDK (`@mulligan/sdk/math`): pricing, pool math and layout.
 * No web3.js and no generated client, so the frontend bundle stays small.
 */
export * from "./pricing.js";
export * from "./pool-math.js";
export * from "./layout.js";
export * from "./sigma.js";
export type { IntLike } from "./int.js";
