import type { DataSource } from "./source";

/**
 * Owner: A5. A stable DataSource that builds the real one on its first method call.
 * Providers create this during render (including the server prerender); hooks only call it
 * inside queryFn/useEffect, which run in the browser, so no clock, timer or connection is
 * touched while rendering.
 */
export function lazyDataSource(mode: DataSource["mode"], create: () => DataSource): DataSource {
  let source: DataSource | null = null;
  const get = (): DataSource => (source ??= create());
  return {
    mode,
    getMarkets: () => get().getMarkets(),
    getPool: () => get().getPool(),
    getUser: (wallet) => get().getUser(wallet),
    getPositions: (owner) => get().getPositions(owner),
    getPosition: (address) => get().getPosition(address),
    getHistory: (symbol, resolution) => get().getHistory(symbol, resolution),
    getFeed: (limit) => get().getFeed(limit),
    getLeaderboard: () => get().getLeaderboard(),
    quote: (request) => get().quote(request),
    open: (input, signer) => get().open(input, signer),
    close: (input, signer) => get().close(input, signer),
    mulligan: (input, signer) => get().mulligan(input, signer),
    cancel: (input, signer) => get().cancel(input, signer),
    faucet: (signer) => get().faucet(signer),
    lpDeposit: (amount, signer) => get().lpDeposit(amount, signer),
    lpWithdraw: (shares, signer) => get().lpWithdraw(shares, signer),
    subscribe: (channels, onEvent) => get().subscribe(channels, onEvent),
  };
}
