import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  type Address,
  appendTransactionMessageInstructions,
  blockhash,
  compileTransaction,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  type Instruction,
  pipe,
  setTransactionMessageComputeUnitPrice,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
} from '@solana/kit';
import { UnsignedTx } from '@mulligan/schemas';
import {
  SOLANA_CLIENT,
  type SolanaClient,
  type TxKind,
} from '../../contracts/index.js';
import { PendingTxStore } from './pending-tx.store.js';

export interface BuildTxInput {
  wallet: Address;
  userId: string;
  kind: TxKind;
  position: Address | null;
  instructions: Instruction[];
}

/**
 * Compiles a v0 message with the gas wallet as fee payer, stores it as pending and returns
 * the unsigned form. The relayer only ever co-signs messages it built here.
 */
@Injectable()
export class TxBuilderService {
  constructor(
    @Inject(SOLANA_CLIENT) private readonly solana: SolanaClient,
    @Inject(PendingTxStore) private readonly store: PendingTxStore,
  ) {}

  async build(input: BuildTxInput): Promise<UnsignedTx> {
    const gas = this.solana.gasSigner.address;
    const latest = await this.solana.getLatestBlockhash();
    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayer(gas, m),
      (m) =>
        setTransactionMessageLifetimeUsingBlockhash(
          {
            blockhash: blockhash(latest.blockhash),
            lastValidBlockHeight: latest.lastValidBlockHeight,
          },
          m,
        ),
      (m) => setTransactionMessageComputeUnitPrice(0n, m),
      (m) => appendTransactionMessageInstructions(input.instructions, m),
    );
    const tx = compileTransaction(message);
    const signers = Object.keys(tx.signatures);
    if (!signers.includes(input.wallet))
      throw new Error(`${input.kind}: wallet is not a signer`);
    const foreign = signers.filter((s) => s !== gas && s !== input.wallet);
    if (foreign.length > 0)
      throw new Error(`${input.kind}: unexpected signers ${foreign.join(',')}`);

    const txId = randomUUID();
    const expiresAt = Math.floor(Date.now() / 1000) + this.store.ttlSeconds;
    const messageB64 = Buffer.from(tx.messageBytes).toString('base64');
    const transaction = getBase64EncodedWireTransaction(tx);
    await this.store.put({
      txId,
      message: messageB64,
      transaction,
      wallet: input.wallet,
      userId: input.userId,
      kind: input.kind,
      position: input.position,
      expiresAt,
    });
    return UnsignedTx.parse({
      txId,
      message: messageB64,
      transaction,
      position: input.position,
      expiresAt,
    });
  }
}
