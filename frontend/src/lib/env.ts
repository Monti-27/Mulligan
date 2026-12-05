import { PublicEnv } from "@mulligan/schemas";

/**
 * Owner: A5. NEXT_PUBLIC_* values must be referenced statically so Next inlines them.
 * Parsed once; a bad value fails the build.
 */
export const env = PublicEnv.parse({
  NEXT_PUBLIC_DATA_MODE: process.env.NEXT_PUBLIC_DATA_MODE,
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || undefined,
  NEXT_PUBLIC_PRIVY_APP_ID: process.env.NEXT_PUBLIC_PRIVY_APP_ID || undefined,
});

export const isLiveMode = env.NEXT_PUBLIC_DATA_MODE === "live";

if (isLiveMode && (!env.NEXT_PUBLIC_API_URL || !env.NEXT_PUBLIC_PRIVY_APP_ID)) {
  throw new Error("NEXT_PUBLIC_DATA_MODE=live needs NEXT_PUBLIC_API_URL and NEXT_PUBLIC_PRIVY_APP_ID");
}

/** Live-mode settings, guaranteed present once the module has loaded in live mode. */
export const liveEnv = {
  apiUrl: env.NEXT_PUBLIC_API_URL ?? "",
  privyAppId: env.NEXT_PUBLIC_PRIVY_APP_ID ?? "",
};
