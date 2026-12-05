import { newPaperAccountId } from "./paper-state";

/**
 * The paper account id and signed-in flag for this browser. Shared by the paper session and
 * the paper data source. Exposed as an external store for useSyncExternalStore; the server
 * snapshot is always signed out, so prerendered HTML never depends on browser storage.
 */

const ACCOUNT_KEY = "mulligan.paper.account";
const SESSION_KEY = "mulligan.paper.session";

function get(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function set(key: string, value: string | null) {
  try {
    if (value === null) globalThis.localStorage?.removeItem(key);
    else globalThis.localStorage?.setItem(key, value);
  } catch {
    // Storage unavailable: the id lives for this tab only.
  }
}

let memoryAccount: string | null = null;

export function paperAccountId(): string {
  const stored = get(ACCOUNT_KEY);
  if (stored) return stored;
  memoryAccount ??= newPaperAccountId();
  set(ACCOUNT_KEY, memoryAccount);
  return memoryAccount;
}

export interface PaperSessionSnapshot {
  authenticated: boolean;
  account: string | null;
}

const SIGNED_OUT: PaperSessionSnapshot = { authenticated: false, account: null };
const subscribers = new Set<() => void>();
let snapshot: PaperSessionSnapshot | null = null;

function emit(next: PaperSessionSnapshot) {
  snapshot = next;
  for (const fn of subscribers) fn();
}

export const paperSession = {
  subscribe(fn: () => void) {
    subscribers.add(fn);
    return () => {
      subscribers.delete(fn);
    };
  },
  getSnapshot(): PaperSessionSnapshot {
    snapshot ??= get(SESSION_KEY) === "1" ? { authenticated: true, account: paperAccountId() } : SIGNED_OUT;
    return snapshot;
  },
  getServerSnapshot(): PaperSessionSnapshot {
    return SIGNED_OUT;
  },
  login() {
    set(SESSION_KEY, "1");
    emit({ authenticated: true, account: paperAccountId() });
  },
  logout() {
    set(SESSION_KEY, null);
    emit(SIGNED_OUT);
  },
};
