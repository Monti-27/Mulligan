import { Inject, Injectable } from '@nestjs/common';
import {
  type Instruction,
  appendTransactionMessageInstructions,
  blockhash,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
} from '@solana/kit';
import { SOLANA_CLIENT, type SolanaClient } from '../../contracts/index.js';

/** Sends instructions that need no oracle price (set_sigma, close_settled), paid and signed by the executor. */
@Injectable()
export class ExecutorTxService {
  constructor(@Inject(SOLANA_CLIENT) private readonly solana: SolanaClient) {}

  async send(instructions: readonly Instruction[]): Promise<string> {
    const latest = await this.solana.getLatestBlockhash();
    const lifetime = { blockhash: blockhash(latest.blockhash), lastValidBlockHeight: latest.lastValidBlockHeight };
    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(this.solana.executorSigner, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(lifetime, m),
      (m) => appendTransactionMessageInstructions(instructions, m),
    );
    const signed = await signTransactionMessageWithSigners(message);
    const signature = await this.solana.sendWireTransaction(getBase64EncodedWireTransaction(signed));
    if ((await this.solana.confirmSignature(signature)) !== 'confirmed') {
      throw new Error(`transaction ${signature} failed`);
    }
    return signature;
  }
}
