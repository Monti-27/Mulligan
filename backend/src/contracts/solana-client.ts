import type {
  Address,
  KeyPairSigner,
  Rpc,
  RpcSubscriptions,
  Signature,
  SolanaRpcApi,
  SolanaRpcSubscriptionsApi,
} from '@solana/kit';
import type { Connection, Keypair } from '@solana/web3.js';

/** Implemented by A2 in infra/solana. Provided globally under SOLANA_CLIENT. */
export interface SolanaClient {
  readonly rpc: Rpc<SolanaRpcApi>;
  readonly rpcSubscriptions: RpcSubscriptions<SolanaRpcSubscriptionsApi>;
  readonly programAddress: Address;
  /** Fee payer and rent payer for every sponsored transaction. */
  readonly gasSigner: KeyPairSigner;
  /** Signs execute_*, set_sigma, liquidate, close_settled. */
  readonly executorSigner: KeyPairSigner;
  /** web3.js twins, only for the Pyth receiver SDK (it needs web3.js + an Anchor Wallet). */
  readonly legacyConnection: Connection;
  readonly executorLegacyKeypair: Keypair;
  getLatestBlockhash(): Promise<{ blockhash: string; lastValidBlockHeight: bigint }>;
  /** Sends a fully signed wire transaction (base64). */
  sendWireTransaction(wireBase64: string): Promise<Signature>;
  confirmSignature(signature: Signature, timeoutMs?: number): Promise<'confirmed' | 'failed'>;
}
