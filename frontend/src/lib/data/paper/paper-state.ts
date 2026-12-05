import { FeedEvent, Pool, Position, UserSummary } from "@mulligan/schemas";
import { getBase58Decoder } from "@solana/kit";
import { z } from "zod";

/**
 * Paper account state, persisted per browser. Validated on load: anything that no longer
 * matches the schemas (old version, hand edits) is dropped and the account starts fresh.
 */
export const PaperState = z.object({
  v: z.literal(1),
  /** Paper account id: a random 32-byte base58 key nobody holds a private key for. */
  account: z.string(),
  user: UserSummary,
  positions: z.array(Position),
  pool: Pool,
  feed: z.array(FeedEvent),
});
export type PaperState = z.infer<typeof PaperState>;

export interface PaperStorage {
  load(): PaperState | null;
  save(state: PaperState): void;
  clear(): void;
}

const KEY = "mulligan.paper.v1";

/** localStorage-backed storage; storage can be missing or throw (private mode), so every call is guarded. */
export const browserStorage: PaperStorage = {
  load() {
    try {
      const raw = globalThis.localStorage?.getItem(KEY);
      if (!raw) return null;
      const parsed = PaperState.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  },
  save(state) {
    try {
      globalThis.localStorage?.setItem(KEY, JSON.stringify(state));
    } catch {
      // Storage full or unavailable: the session keeps working in memory.
    }
  },
  clear() {
    try {
      globalThis.localStorage?.removeItem(KEY);
    } catch {
      // ignore
    }
  },
};

export const memoryStorage = (): PaperStorage => {
  let state: PaperState | null = null;
  return {
    load: () => state,
    save: (s) => {
      state = s;
    },
    clear: () => {
      state = null;
    },
  };
};

export function newPaperAccountId(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return getBase58Decoder().decode(bytes);
}
