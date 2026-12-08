import { HttpStatus } from '@nestjs/common';
import {
  AccountRole,
  address,
  decompileTransactionMessage,
  generateKeyPairSigner,
  getBase58Decoder,
  getCompiledTransactionMessageDecoder,
  getTransactionMessageComputeUnitPrice,
  getTransactionDecoder,
  getTransactionEncoder,
  type Instruction,
  type KeyPairSigner,
  type Signature,
  signBytes,
  type TransactionMessageBytes,
} from '@solana/kit';
import type { Redis } from '@upstash/redis';
import type { ServerEnv, StreamEvent, UnsignedTx } from '@mulligan/schemas';
import { ApiException } from '../../common/api-exception.js';
import {
  type SolanaClient,
  type StreamPublisher,
  TxEventBus,
  type TxSettledEvent,
} from '../../contracts/index.js';
import { PendingTxStore } from './pending-tx.store.js';
import { TxBuilderService } from './tx-builder.service.js';
import { TxSubmitService } from './tx-submit.service.js';
import { messageSigners, verifyEd25519 } from './wire.js';

const MEMO = address('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
const TTL_S = 60;
const b64 = (bytes: Uint8Array | ArrayLike<number>) =>
  Buffer.from(Uint8Array.from(bytes)).toString('base64');

/** In-memory stand-in for the Upstash client: set (nx, ex), get, del. Test-only. */
function createMemoryRedis(): Redis {
  const store = new Map<string, { value: unknown; expiresAtMs: number }>();
  const live = (key: string) => {
    const entry = store.get(key);
    if (entry && entry.expiresAtMs <= Date.now()) store.delete(key);
    return store.get(key);
  };
  const fake = {
    async set(
      key: string,
      value: unknown,
      opts?: { ex?: number; nx?: boolean },
    ) {
      if (opts?.nx && live(key)) return null;
      store.set(key, {
        value,
        expiresAtMs: opts?.ex ? Date.now() + opts.ex * 1000 : Infinity,
      });
      return 'OK';
    },
    async get(key: string) {
      return live(key)?.value ?? null;
    },
    async del(key: string) {
      return store.delete(key) ? 1 : 0;
    },
  };
  return fake as unknown as Redis;
}

async function expectApiError(
  promise: Promise<unknown>,
  status: HttpStatus,
  code: string,
) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ApiException);
  expect((error as ApiException).getStatus()).toBe(status);
  expect((error as ApiException).code).toBe(code);
}

describe('TxSubmitService', () => {
  let gas: KeyPairSigner;
  let wallet: KeyPairSigner;
  let stranger: KeyPairSigner;
  let solana: SolanaClient;
  let sendWire: ReturnType<typeof vi.fn<(wire: string) => Promise<Signature>>>;
  let confirm: ReturnType<typeof vi.fn<() => Promise<'confirmed' | 'failed'>>>;
  let builder: TxBuilderService;
  let service: TxSubmitService;
  let bus: TxEventBus;
  let published: StreamEvent[];
  let settled: TxSettledEvent[];

  beforeAll(async () => {
    [gas, wallet, stranger] = await Promise.all([
      generateKeyPairSigner(),
      generateKeyPairSigner(),
      generateKeyPairSigner(),
    ]);
  });

  beforeEach(() => {
    sendWire = vi.fn(async (wire: string) => {
      const tx = getTransactionDecoder().decode(Buffer.from(wire, 'base64'));
      return getBase58Decoder().decode(
        Object.values(tx.signatures)[0]!,
      ) as Signature;
    });
    confirm = vi.fn(async () => 'confirmed' as const);
    solana = {
      gasSigner: gas,
      getLatestBlockhash: async () => ({
        blockhash: MEMO,
        lastValidBlockHeight: 1_000n,
      }),
      sendWireTransaction: sendWire,
      confirmSignature: confirm,
      rpc: {
        getSignatureStatuses: () => ({ send: async () => ({ value: [null] }) }),
      },
    } as unknown as SolanaClient;
    const store = new PendingTxStore(createMemoryRedis(), {
      PENDING_TX_TTL_S: TTL_S,
    } as ServerEnv);
    builder = new TxBuilderService(solana, store);
    bus = new TxEventBus();
    settled = [];
    bus.events$.subscribe((e) => settled.push(e));
    published = [];
    const stream: StreamPublisher = { publish: (e) => published.push(e) };
    service = new TxSubmitService(solana, store, bus, stream);
  });

  afterEach(() => vi.restoreAllMocks());

  const build = (
    signer = wallet,
    userId = 'did:privy:alice',
  ): Promise<UnsignedTx> => {
    const instruction: Instruction = {
      programAddress: MEMO,
      accounts: [
        { address: signer.address, role: AccountRole.READONLY_SIGNER },
        { address: gas.address, role: AccountRole.WRITABLE_SIGNER },
      ],
      data: new TextEncoder().encode('mulligan'),
    };
    return builder.build({
      wallet: signer.address,
      userId,
      kind: 'request_open',
      position: null,
      instructions: [instruction],
    });
  };

  const signMessage = async (unsigned: UnsignedTx, signer = wallet) =>
    getBase58Decoder().decode(
      await signBytes(
        signer.keyPair.privateKey,
        Buffer.from(unsigned.message, 'base64'),
      ),
    );

  it('builds a v0 message with the gas wallet as fee payer and the wallet as second signer', async () => {
    const unsigned = await build();
    const signers = messageSigners(Buffer.from(unsigned.message, 'base64'));
    expect(signers).toEqual([gas.address, wallet.address]);
    const wire = getTransactionDecoder().decode(
      Buffer.from(unsigned.transaction, 'base64'),
    );
    expect(b64(wire.messageBytes)).toBe(unsigned.message);
    const message = decompileTransactionMessage(
      getCompiledTransactionMessageDecoder().decode(wire.messageBytes),
    );
    if (message.version !== 0) throw new Error('Expected a v0 transaction');
    expect(getTransactionMessageComputeUnitPrice(message)).toBe(0n);
    expect(unsigned.expiresAt).toBeGreaterThan(Date.now() / 1000);
  });

  it('accepts a valid wallet signature, co-signs and sends once', async () => {
    const unsigned = await build();
    const result = await service.submit('did:privy:alice', {
      txId: unsigned.txId,
      signature: await signMessage(unsigned),
    });

    expect(result.status).toBe('submitted');
    expect(sendWire).toHaveBeenCalledTimes(1);
    const sent = getTransactionDecoder().decode(
      Buffer.from(sendWire.mock.calls[0]![0], 'base64'),
    );
    expect(b64(sent.messageBytes)).toBe(unsigned.message);
    expect(Object.keys(sent.signatures)).toEqual([gas.address, wallet.address]);
    expect(
      verifyEd25519(
        gas.address,
        sent.messageBytes,
        sent.signatures[gas.address]!,
      ),
    ).toBe(true);
    expect(
      verifyEd25519(
        wallet.address,
        sent.messageBytes,
        sent.signatures[wallet.address]!,
      ),
    ).toBe(true);
    expect(result.signature).toBe(
      getBase58Decoder().decode(sent.signatures[gas.address]!),
    );

    await vi.waitFor(() => expect(settled).toHaveLength(1));
    expect(settled[0]).toMatchObject({
      txId: unsigned.txId,
      kind: 'request_open',
      status: 'confirmed',
      wallet: wallet.address,
    });
    expect(published).toEqual([
      {
        type: 'tx',
        data: {
          txId: unsigned.txId,
          wallet: wallet.address,
          signature: result.signature,
          status: 'confirmed',
        },
      },
    ]);
  });

  it('accepts a signed wire transaction from an external wallet', async () => {
    const unsigned = await build();
    const tx = getTransactionDecoder().decode(
      Buffer.from(unsigned.transaction, 'base64'),
    );
    const sig = await signBytes(wallet.keyPair.privateKey, tx.messageBytes);
    const signed = b64(
      getTransactionEncoder().encode({
        ...tx,
        signatures: { ...tx.signatures, [wallet.address]: sig },
      }),
    );
    const result = await service.submit('did:privy:alice', {
      txId: unsigned.txId,
      signedTransaction: signed,
    });
    expect(result.status).toBe('submitted');
    expect(sendWire).toHaveBeenCalledTimes(1);
  });

  it('rejects a tampered message even when the wallet signed the tampered bytes', async () => {
    const unsigned = await build();
    const tx = getTransactionDecoder().decode(
      Buffer.from(unsigned.transaction, 'base64'),
    );
    const tampered = Uint8Array.from(tx.messageBytes);
    tampered[tampered.length - 1] ^= 0xff;
    const sig = await signBytes(wallet.keyPair.privateKey, tampered);
    const signed = b64(
      getTransactionEncoder().encode({
        messageBytes: tampered as unknown as TransactionMessageBytes,
        signatures: { ...tx.signatures, [wallet.address]: sig },
      }),
    );
    await expectApiError(
      service.submit('did:privy:alice', {
        txId: unsigned.txId,
        signedTransaction: signed,
      }),
      HttpStatus.BAD_REQUEST,
      'message_mismatch',
    );
    expect(sendWire).not.toHaveBeenCalled();
  });

  it('rejects a signature from the wrong signer', async () => {
    const unsigned = await build();
    await expectApiError(
      service.submit('did:privy:alice', {
        txId: unsigned.txId,
        signature: await signMessage(unsigned, stranger),
      }),
      HttpStatus.BAD_REQUEST,
      'invalid_signature',
    );
    expect(sendWire).not.toHaveBeenCalled();
  });

  it('rejects an unknown or expired tx id', async () => {
    await expectApiError(
      service.submit('did:privy:alice', {
        txId: crypto.randomUUID(),
        signature: '1'.repeat(64),
      }),
      HttpStatus.GONE,
      'tx_expired',
    );
    const unsigned = await build();
    const signature = await signMessage(unsigned);
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + (TTL_S + 1) * 1000);
    await expectApiError(
      service.submit('did:privy:alice', { txId: unsigned.txId, signature }),
      HttpStatus.GONE,
      'tx_expired',
    );
    expect(sendWire).not.toHaveBeenCalled();
  });

  it('sends a tx id only once', async () => {
    const unsigned = await build();
    const signature = await signMessage(unsigned);
    await service.submit('did:privy:alice', { txId: unsigned.txId, signature });
    await expectApiError(
      service.submit('did:privy:alice', { txId: unsigned.txId, signature }),
      HttpStatus.CONFLICT,
      'tx_already_submitted',
    );
    expect(sendWire).toHaveBeenCalledTimes(1);
  });

  it('allows a retry when the send itself failed', async () => {
    const unsigned = await build();
    const signature = await signMessage(unsigned);
    sendWire.mockRejectedValueOnce(new Error('rpc down'));
    await expect(
      service.submit('did:privy:alice', { txId: unsigned.txId, signature }),
    ).rejects.toThrow('rpc down');
    await expect(
      service.submit('did:privy:alice', { txId: unsigned.txId, signature }),
    ).resolves.toMatchObject({
      status: 'submitted',
    });
    expect(sendWire).toHaveBeenCalledTimes(2);
  });

  it('rejects a submit from another Privy session', async () => {
    const unsigned = await build();
    await expectApiError(
      service.submit('did:privy:mallory', {
        txId: unsigned.txId,
        signature: await signMessage(unsigned),
      }),
      HttpStatus.FORBIDDEN,
      'tx_forbidden',
    );
  });

  it('reports a failed confirmation on the bus and the stream', async () => {
    confirm.mockResolvedValueOnce('failed');
    const unsigned = await build();
    await service.submit('did:privy:alice', {
      txId: unsigned.txId,
      signature: await signMessage(unsigned),
    });
    await vi.waitFor(() => expect(published).toHaveLength(1));
    expect(settled[0]).toMatchObject({
      status: 'failed',
      error: 'Transaction was not confirmed in time',
    });
    expect(published[0]).toMatchObject({
      type: 'tx',
      data: { status: 'failed' },
    });
  });
});
