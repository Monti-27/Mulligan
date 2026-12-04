import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import {
  address,
  type Signature,
  signBytes,
  type SignatureBytes,
} from '@solana/kit';
import type { TxSubmitRequest, TxSubmitResponse } from '@mulligan/schemas';
import {
  ApiException,
  badRequest,
  conflict,
  forbidden,
} from '../../common/api-exception.js';
import { describeTransactionError } from '../../common/program-errors.js';
import {
  SOLANA_CLIENT,
  type SolanaClient,
  STREAM_PUBLISHER,
  type StreamPublisher,
  TxEventBus,
} from '../../contracts/index.js';
import { type PendingTx, PendingTxStore } from './pending-tx.store.js';
import {
  assembleWireTransaction,
  bytesEqual,
  decodeBase58Signature,
  decodeWireTransaction,
  verifyEd25519,
} from './wire.js';

const expired = () =>
  new ApiException(
    'tx_expired',
    'Transaction expired or unknown, request a new one',
    HttpStatus.GONE,
  );

/**
 * POST /tx/submit: checks the wallet signature against the stored message, co-signs as fee
 * payer, sends once, answers immediately and reports the outcome on the bus and the stream.
 */
@Injectable()
export class TxSubmitService {
  private readonly logger = new Logger(TxSubmitService.name);

  constructor(
    @Inject(SOLANA_CLIENT) private readonly solana: SolanaClient,
    @Inject(PendingTxStore) private readonly store: PendingTxStore,
    @Inject(TxEventBus) private readonly bus: TxEventBus,
    @Inject(STREAM_PUBLISHER) private readonly stream: StreamPublisher,
  ) {}

  async submit(
    userId: string,
    body: TxSubmitRequest,
  ): Promise<TxSubmitResponse> {
    const pending = await this.store.get(body.txId);
    if (!pending || pending.expiresAt < Math.floor(Date.now() / 1000))
      throw expired();
    if (pending.userId !== userId)
      throw forbidden(
        'tx_forbidden',
        'This transaction belongs to another session',
      );

    const messageBytes = Buffer.from(pending.message, 'base64');
    const wallet = address(pending.wallet);
    const walletSignature = this.walletSignature(body, messageBytes, wallet);
    if (!verifyEd25519(wallet, messageBytes, walletSignature)) {
      throw badRequest(
        'invalid_signature',
        'Signature does not match the wallet and transaction',
      );
    }

    if (!(await this.store.claimSubmit(pending.txId))) {
      throw conflict(
        'tx_already_submitted',
        'This transaction was already submitted',
      );
    }

    let signature: Signature;
    try {
      const gasSignature = await signBytes(
        this.solana.gasSigner.keyPair.privateKey,
        messageBytes,
      );
      const wire = assembleWireTransaction(
        messageBytes,
        new Map([
          [this.solana.gasSigner.address, gasSignature],
          [wallet, walletSignature],
        ]),
      );
      signature = await this.solana.sendWireTransaction(wire);
    } catch (error) {
      await this.store.releaseSubmit(pending.txId);
      throw error;
    }

    this.track(pending, signature).catch((error: unknown) =>
      this.logger.error(
        `tx ${pending.txId} tracking failed`,
        error instanceof Error ? error.stack : String(error),
      ),
    );
    return { signature, status: 'submitted' };
  }

  private walletSignature(
    body: TxSubmitRequest,
    messageBytes: Uint8Array,
    wallet: string,
  ): SignatureBytes {
    if (body.signature) {
      const signature = decodeBase58Signature(body.signature);
      if (!signature)
        throw badRequest(
          'invalid_signature',
          'Signature must be 64 bytes of base58',
        );
      return signature;
    }
    const signed = body.signedTransaction
      ? decodeWireTransaction(body.signedTransaction)
      : null;
    if (!signed)
      throw badRequest(
        'invalid_transaction',
        'Signed transaction could not be decoded',
      );
    if (!bytesEqual(signed.messageBytes, messageBytes)) {
      throw badRequest(
        'message_mismatch',
        'Signed transaction differs from the one that was built',
      );
    }
    const signature = signed.signatures[address(wallet)];
    if (!signature)
      throw badRequest(
        'missing_signature',
        'Transaction is not signed by the wallet',
      );
    return signature;
  }

  /** Waits for the outcome, then tells the executor (bus) and the user (stream). */
  private async track(pending: PendingTx, signature: Signature): Promise<void> {
    const status = await this.solana.confirmSignature(signature);
    const error =
      status === 'failed' ? await this.failureReason(signature) : undefined;
    this.bus.emit({
      txId: pending.txId,
      signature,
      wallet: pending.wallet,
      kind: pending.kind,
      position: pending.position,
      status,
      ...(error ? { error } : {}),
    });
    this.stream.publish({
      type: 'tx',
      data: {
        txId: pending.txId,
        wallet: pending.wallet,
        signature,
        status,
        ...(error ? { error } : {}),
      },
    });
  }

  private async failureReason(signature: Signature): Promise<string> {
    try {
      const { value } = await this.solana.rpc
        .getSignatureStatuses([signature])
        .send();
      const err = value[0]?.err;
      return err
        ? describeTransactionError(err)
        : 'Transaction was not confirmed in time';
    } catch {
      return 'Transaction status unknown';
    }
  }
}
