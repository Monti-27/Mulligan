"use client";

import { useSession } from "@/lib/session/use-session";
import { FaucetButton } from "./faucet-button";

/** The faucet only makes sense once there is an account to fund. */
export function HeaderFaucet() {
  const { authenticated } = useSession();
  if (!authenticated) return null;
  return <FaucetButton compactOnMobile />;
}
