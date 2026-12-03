import { PrivyClient } from '@privy-io/node';
import type { ServerEnv } from '@mulligan/schemas';

export const ACCESS_TOKEN_VERIFIER = Symbol('ACCESS_TOKEN_VERIFIER');

/** Verifies a Privy access token and returns the Privy user id (`did:privy:...`). */
export interface AccessTokenVerifier {
  verify(accessToken: string): Promise<{ userId: string }>;
}

export function createPrivyVerifier(
  config: Pick<
    ServerEnv,
    'PRIVY_APP_ID' | 'PRIVY_APP_SECRET' | 'PRIVY_JWT_VERIFICATION_KEY'
  >,
): AccessTokenVerifier {
  const privy = new PrivyClient({
    appId: config.PRIVY_APP_ID,
    appSecret: config.PRIVY_APP_SECRET,
    jwtVerificationKey: config.PRIVY_JWT_VERIFICATION_KEY,
  });
  const auth = privy.utils().auth();
  return {
    async verify(accessToken) {
      const claims = await auth.verifyAccessToken(accessToken);
      return { userId: claims.user_id };
    },
  };
}
