import { createRequire } from 'node:module';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  type Keypair,
  PublicKey,
  type Transaction,
  TransactionInstruction,
  VersionedTransaction,
} from '@solana/web3.js';
// The package's ESM .d.ts files use extensionless relative imports (unresolvable under nodenext)
// and its ESM build fails in Node (jito.mjs deep import). The CJS build and types are sound.
import type { PythSolanaReceiver } from '@pythnetwork/pyth-solana-receiver' with { 'resolution-mode': 'require' };
import { SOLANA_CLIENT, type SolanaClient } from '../../contracts/index.js';
import { feedKey } from './hermes-messages.js';

type ReceiverModule = typeof import('@pythnetwork/pyth-solana-receiver', {
  with: { 'resolution-mode': 'require' },
});
type ReceiverWallet = ConstructorParameters<typeof PythSolanaReceiver>[0]['wallet'];
const requireCjs = createRequire(import.meta.url);

/** Any web3.js copy's instruction (the SDK resolves its own copy of @solana/web3.js). */
export interface LegacyInstructionLike {
  programId: { toBase58(): string };
  keys: readonly { pubkey: { toBase58(): string }; isSigner: boolean; isWritable: boolean }[];
  data: Uint8Array;
}

export type PriceConsumer = (priceUpdateAccount: string) => Promise<LegacyInstructionLike>;

/**
 * Posts a Hermes update with PythSolanaReceiver (executor pays and signs), runs one consumer
 * instruction against the posted PriceUpdateV2 account, and closes the update accounts after.
 */
@Injectable()
export class PythPosterService {
  private readonly logger = new Logger(PythPosterService.name);
  private receiver: Promise<PythSolanaReceiver> | null = null;

  constructor(@Inject(SOLANA_CLIENT) private readonly solana: SolanaClient) {}

  /** Returns the signatures of every transaction sent, in order; the consumer's is last. */
  async postAndConsume(updates: string[], feedId: string, consumer: PriceConsumer): Promise<string[]> {
    const receiver = await this.load();
    const builder = receiver.newTransactionBuilder({ closeUpdateAccounts: true });
    await builder.addPostPriceUpdates(updates);
    await builder.addPriceConsumerInstructions(async (getPriceUpdateAccount) => [
      {
        instruction: toLocalInstruction(await consumer(getPriceUpdateAccount(`0x${feedKey(feedId)}`).toBase58())),
        signers: [],
      },
    ]);
    const txs = await builder.buildVersionedTransactions({});
    return receiver.provider.sendAll(txs, { commitment: 'confirmed', preflightCommitment: 'confirmed' });
  }

  /**
   * Loaded lazily: the receiver pulls jito-ts and @solana/web3.js 1.77 at load time, and a broken
   * install must not stop the API from booting. A failed load is retried on the next call.
   */
  private load(): Promise<PythSolanaReceiver> {
    this.receiver ??= new Promise<PythSolanaReceiver>((resolve) => {
      const { PythSolanaReceiver: Receiver } = requireCjs(
        '@pythnetwork/pyth-solana-receiver',
      ) as ReceiverModule;
      resolve(
        new Receiver({
          connection: this.solana.legacyConnection,
          wallet: keypairWallet(this.solana.executorLegacyKeypair),
        }),
      );
    }).catch((err: unknown) => {
      this.receiver = null;
      this.logger.error(`@pythnetwork/pyth-solana-receiver failed to load: ${String(err)}`);
      throw err;
    });
    return this.receiver;
  }
}

/** Rebuilds an instruction with the backend's web3.js classes, which the receiver shares. */
export function toLocalInstruction(ix: LegacyInstructionLike): TransactionInstruction {
  return new TransactionInstruction({
    programId: new PublicKey(ix.programId.toBase58()),
    keys: ix.keys.map((k) => ({
      pubkey: new PublicKey(k.pubkey.toBase58()),
      isSigner: k.isSigner,
      isWritable: k.isWritable,
    })),
    data: Buffer.from(ix.data),
  });
}

/** Anchor's Wallet interface over a plain keypair (Anchor's NodeWallet is not exported in ESM). */
export function keypairWallet(keypair: Keypair): ReceiverWallet {
  const sign = <T extends Transaction | VersionedTransaction>(tx: T): T => {
    if (tx instanceof VersionedTransaction) tx.sign([keypair]);
    else tx.partialSign(keypair);
    return tx;
  };
  return {
    publicKey: keypair.publicKey,
    payer: keypair,
    signTransaction: async (tx) => sign(tx),
    signAllTransactions: async (txs) => txs.map((tx) => sign(tx)),
  };
}
