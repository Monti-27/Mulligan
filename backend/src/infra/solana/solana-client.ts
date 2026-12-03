import {
  address,
  type Base64EncodedWireTransaction,
  createKeyPairSignerFromBytes,
  createSolanaRpc,
  createSolanaRpcSubscriptions,
  type Signature,
} from '@solana/kit';
import { Connection, Keypair } from '@solana/web3.js';
import type { ServerEnv } from '@mulligan/schemas';
import type { SolanaClient } from '../../contracts/index.js';
import { parseKeypairSecret } from './keys.js';

type ClientEnv = Pick<
  ServerEnv,
  | 'HELIUS_RPC_URL'
  | 'HELIUS_WS_URL'
  | 'GAS_WALLET_SECRET'
  | 'EXECUTOR_SECRET'
  | 'PROGRAM_ID'
  | 'PENDING_TX_TTL_S'
>;

/** Builds the SOLANA_CLIENT: Kit rpc + subscriptions, both signers and their web3.js twins. */
export async function createSolanaClient(
  env: ClientEnv,
): Promise<SolanaClient> {
  const rpc = createSolanaRpc(env.HELIUS_RPC_URL);
  const rpcSubscriptions = createSolanaRpcSubscriptions(env.HELIUS_WS_URL);
  const gasBytes = parseKeypairSecret(
    env.GAS_WALLET_SECRET,
    'GAS_WALLET_SECRET',
  );
  const executorBytes = parseKeypairSecret(
    env.EXECUTOR_SECRET,
    'EXECUTOR_SECRET',
  );
  const gasSigner = await createKeyPairSignerFromBytes(gasBytes);
  const executorSigner = await createKeyPairSignerFromBytes(executorBytes);
  const legacyConnection = new Connection(env.HELIUS_RPC_URL, {
    commitment: 'confirmed',
    wsEndpoint: env.HELIUS_WS_URL,
  });
  const executorLegacyKeypair = Keypair.fromSecretKey(executorBytes);
  const defaultConfirmTimeoutMs = env.PENDING_TX_TTL_S * 1000;

  async function statusOf(
    signature: Signature,
  ): Promise<'confirmed' | 'failed' | null> {
    const { value } = await rpc.getSignatureStatuses([signature]).send();
    const status = value[0];
    if (!status) return null;
    if (status.err) return 'failed';
    return status.confirmationStatus === 'confirmed' ||
      status.confirmationStatus === 'finalized'
      ? 'confirmed'
      : null;
  }

  return {
    rpc,
    rpcSubscriptions,
    programAddress: address(env.PROGRAM_ID),
    gasSigner,
    executorSigner,
    legacyConnection,
    executorLegacyKeypair,

    async getLatestBlockhash() {
      const { value } = await rpc
        .getLatestBlockhash({ commitment: 'confirmed' })
        .send();
      return {
        blockhash: value.blockhash,
        lastValidBlockHeight: value.lastValidBlockHeight,
      };
    },

    async sendWireTransaction(wireBase64: string) {
      return rpc
        .sendTransaction(wireBase64 as Base64EncodedWireTransaction, {
          encoding: 'base64',
          preflightCommitment: 'confirmed',
        })
        .send();
    },

    /**
     * Resolves 'confirmed' once the signature reaches confirmed commitment without error and
     * 'failed' on a transaction error or when timeoutMs passes first.
     */
    async confirmSignature(
      signature: Signature,
      timeoutMs = defaultConfirmTimeoutMs,
    ) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const notifications = await rpcSubscriptions
          .signatureNotifications(signature, { commitment: 'confirmed' })
          .subscribe({ abortSignal: controller.signal });
        // The transaction may have landed before the subscription opened.
        const early = await statusOf(signature);
        if (early) return early;
        for await (const notification of notifications) {
          return notification.value.err ? 'failed' : 'confirmed';
        }
        return 'failed';
      } catch (error) {
        if (controller.signal.aborted) return 'failed';
        // Subscription transport failed: fall back to one status read.
        return (
          (await statusOf(signature).catch(() => null)) ?? Promise.reject(error)
        );
      } finally {
        clearTimeout(timer);
        controller.abort();
      }
    },
  };
}
