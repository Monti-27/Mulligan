/** DI tokens shared by every backend module. See SPEC.md section 5. */
export const APP_CONFIG = Symbol('APP_CONFIG');
export const SOLANA_CLIENT = Symbol('SOLANA_CLIENT');
export const REDIS = Symbol('REDIS');
export const CHAIN_READER = Symbol('CHAIN_READER');
export const PRICE_FEED = Symbol('PRICE_FEED');
export const STREAM_PUBLISHER = Symbol('STREAM_PUBLISHER');
