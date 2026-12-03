import {
  AccountRole,
  type Address,
  address,
  generateKeyPairSigner,
  getCompiledTransactionMessageDecoder,
  type KeyPairSigner,
} from '@solana/kit';
import {
  findAssociatedTokenPda,
  TOKEN_PROGRAM_ADDRESS,
} from '@solana-program/token';
import {
  findConfigPda,
  findLpMintPda,
  findMintAuthorityPda,
  findPoolPda,
  findPositionPda,
  findUserPda,
  findVaultPda,
  getMarketEncoder,
  getPositionEncoder,
  getRequestOpenInstructionDataDecoder,
} from '@mulligan/sdk';
import { getAddressEncoder } from '@solana/kit';
import type { SolanaClient } from '../../contracts/index.js';
import type { PendingTxStore } from '../../modules/tx/pending-tx.store.js';
import { TxBuilderService } from '../../modules/tx/tx-builder.service.js';
import { messageSigners } from '../../modules/tx/wire.js';
import { createPdas } from './pdas.js';
import { createMulliganProgram } from './program.js';

const PROGRAM = address('HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz');
const USDC = address('So11111111111111111111111111111111111111112');
const MARKET = address('7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU');
const SYSTEM = address('11111111111111111111111111111111');
const getAddressBytes = (a: Address) => getAddressEncoder().encode(a);

describe('createMulliganProgram (generated client adapter)', () => {
  let gas: KeyPairSigner;
  let wallet: KeyPairSigner;
  let solana: SolanaClient;

  beforeAll(async () => {
    [gas, wallet] = await Promise.all([
      generateKeyPairSigner(),
      generateKeyPairSigner(),
    ]);
    solana = {
      rpc: {},
      programAddress: PROGRAM,
      gasSigner: gas,
      getLatestBlockhash: async () => ({
        blockhash: PROGRAM,
        lastValidBlockHeight: 10n,
      }),
    } as unknown as SolanaClient;
  });

  it('derives the same PDAs as the SDK finders', async () => {
    const pdas = createPdas(PROGRAM);
    expect(await pdas.config()).toBe((await findConfigPda())[0]);
    expect(await pdas.pool()).toBe((await findPoolPda())[0]);
    expect(await pdas.vault()).toBe((await findVaultPda())[0]);
    expect(await pdas.lpMint()).toBe((await findLpMintPda())[0]);
    expect(await pdas.mintAuthority()).toBe((await findMintAuthorityPda())[0]);
    expect(await pdas.user(wallet.address)).toBe(
      (await findUserPda(wallet.address))[0],
    );
    expect(await pdas.position(wallet.address, 3n)).toBe(
      (await findPositionPda(wallet.address, 3n))[0],
    );
  });

  it('builds request_open with SPEC accounts, gas as rent payer and encoded args', async () => {
    const program = createMulliganProgram(solana);
    const pdas = createPdas(PROGRAM);
    const position = await pdas.position(wallet.address, 3n);
    const ix = await program.requestOpen({
      owner: wallet.address,
      market: MARKET,
      position,
      usdcMint: USDC,
      nonce: 3n,
      side: 1,
      collateral: 10_000_000n,
      leverageX10: 50,
      mulliganWindowIndex: 0,
      acceptablePrice: 15_000_000_000n,
    });
    const [ownerUsdc] = await findAssociatedTokenPda({
      owner: wallet.address,
      mint: USDC,
      tokenProgram: TOKEN_PROGRAM_ADDRESS,
    });
    expect(ix.programAddress).toBe(PROGRAM);
    expect(ix.accounts?.map((a) => a.address)).toEqual([
      wallet.address,
      gas.address,
      await pdas.config(),
      MARKET,
      await pdas.pool(),
      await pdas.vault(),
      await pdas.user(wallet.address),
      position,
      ownerUsdc,
      TOKEN_PROGRAM_ADDRESS,
      SYSTEM,
    ]);
    expect(ix.accounts?.[0]?.role).toBe(AccountRole.READONLY_SIGNER);
    expect(ix.accounts?.[1]?.role).toBe(AccountRole.WRITABLE_SIGNER);
    const data = getRequestOpenInstructionDataDecoder().decode(ix.data!);
    expect(data).toMatchObject({
      nonce: 3n,
      side: 1,
      collateral: 10_000_000n,
      leverageX10: 50,
      acceptablePrice: 15_000_000_000n,
    });
    expect(data.mulliganWindowIndex).toEqual({ __option: 'Some', value: 0 });
  });

  it('compiles every user instruction with only the gas wallet (fee payer) and the owner as signers', async () => {
    const program = createMulliganProgram(solana);
    const pdas = createPdas(PROGRAM);
    const position = await pdas.position(wallet.address, 0n);
    const lpMint = await pdas.lpMint();
    const owned = {
      owner: wallet.address,
      position,
      market: MARKET,
      usdcMint: USDC,
    };
    const store = {
      ttlSeconds: 60,
      put: async () => undefined,
    } as unknown as PendingTxStore;
    const builder = new TxBuilderService(solana, store);
    const built = {
      request_open: await program.requestOpen({
        ...owned,
        nonce: 0n,
        side: 0,
        collateral: 1n,
        leverageX10: 20,
        mulliganWindowIndex: null,
        acceptablePrice: 1n,
      }),
      request_close: await program.requestClose({
        ...owned,
        acceptablePrice: 1n,
      }),
      request_mulligan: await program.requestMulligan(owned),
      cancel_request: await program.cancelRequest(owned),
      faucet: await program.faucet({ owner: wallet.address, usdcMint: USDC }),
      lp_deposit: await program.lpDeposit({
        owner: wallet.address,
        usdcMint: USDC,
        lpMint,
        amount: 5n,
      }),
      lp_withdraw: await program.lpWithdraw({
        owner: wallet.address,
        usdcMint: USDC,
        lpMint,
        shares: 5n,
      }),
    } as const;
    for (const [kind, instruction] of Object.entries(built)) {
      const unsigned = await builder.build({
        wallet: wallet.address,
        userId: 'did:privy:alice',
        kind: kind as keyof typeof built,
        position: null,
        instructions: [instruction],
      });
      const bytes = Buffer.from(unsigned.message, 'base64');
      expect(getCompiledTransactionMessageDecoder().decode(bytes).version).toBe(
        0,
      );
      const signers = messageSigners(bytes);
      expect(signers[0]).toBe(gas.address);
      expect(new Set(signers)).toEqual(new Set([gas.address, wallet.address]));
    }
  });
});

describe('createMulliganProgram reads (generated codecs, fake RPC)', () => {
  const OWNER = address('9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM');
  const POSITION = address('4Nd1mBQtrMJVYVfKf2PJy9NZUZdTAsp7D4xWLs4gDB4T');
  const positionBytes = Uint8Array.from(
    getPositionEncoder().encode({
      owner: OWNER,
      market: MARKET,
      nonce: 7n,
      side: 1,
      status: 2,
      collateral: 100_000_000n,
      sizeUsd: 500_000_000n,
      entryPrice: 15_000_000_000n,
      openedAt: 1n,
      mulliganWindowIndex: 0,
      mulliganUntil: 601n,
      mulliganPremium: 1n,
      mulliganCap: 100_000_000n,
      reserved: 1n,
      pending: 2,
      requestedAt: 5n,
      acceptablePrice: 14_000_000_000n,
      escrow: 0n,
      exitPrice: 0n,
      pnl: -3n,
      refund: 0n,
      feesPaid: 0n,
      closedAt: 0n,
      rejectReason: 0,
      bump: 255,
    }),
  );
  const marketBytes = Uint8Array.from(
    getMarketEncoder().encode({
      symbol: new Uint8Array([83, 79, 76, 0, 0, 0, 0, 0]),
      symbolLen: 3,
      feedId: new Uint8Array(32).fill(7),
      sigmaDailyBps: 331,
      sigmaFloorBps: 150,
      sigmaMaxStepBps: 2000,
      sigmaUpdatedAt: 1n,
      longOi: 0n,
      shortOi: 0n,
      maxOiBps: 5000,
      maxPositionUsd: 1n,
      minCollateral: 1n,
      minLeverageX10: 11,
      maxLeverageX10: 200,
      maintenanceBps: 50,
      maxProfitBps: 9000,
      mulliganWindows: [0, 1, 2, 3].map((i) => ({
        seconds: i === 0 ? 600 : 0,
        sqrtDayFraction1e6: 0,
        enabled: i === 0,
      })),
      bump: 254,
    }),
  );
  const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64');
  const rpcAccount = (bytes: Uint8Array, owner: Address = PROGRAM) => ({
    data: [b64(bytes), 'base64'],
    executable: false,
    lamports: 1n,
    owner,
    space: BigInt(bytes.length),
  });

  it('keeps owner at offset 8 and status at offset 81 in the generated layout', () => {
    expect(Buffer.from(positionBytes.subarray(8, 40))).toEqual(
      Buffer.from(getAddressBytes(OWNER)),
    );
    expect(positionBytes[81]).toBe(2);
  });

  it('decodes a fetched position and ignores accounts of another program or type', async () => {
    const accounts = new Map<string, ReturnType<typeof rpcAccount>>([
      [POSITION, rpcAccount(positionBytes)],
      [MARKET, rpcAccount(marketBytes)],
      [OWNER, rpcAccount(positionBytes, SYSTEM)],
    ]);
    const rpc = {
      getAccountInfo: (a: string) => ({
        send: async () => ({ value: accounts.get(a) ?? null }),
      }),
    };
    const program = createMulliganProgram({
      programAddress: PROGRAM,
      rpc,
    } as unknown as SolanaClient);
    expect(await program.fetchPosition(POSITION)).toMatchObject({
      owner: OWNER,
      nonce: 7n,
      status: 2,
      pnl: -3n,
    });
    expect(await program.fetchPosition(MARKET)).toBeNull();
    expect(await program.fetchPosition(OWNER)).toBeNull();
    expect(await program.fetchMarket(MARKET)).toMatchObject({
      symbolLen: 3,
      sigmaDailyBps: 331,
    });
  });

  it('lists positions with discriminator, owner (8) and status (81) memcmp filters', async () => {
    const getProgramAccounts = vi.fn((_p: Address, _c: unknown) => ({
      send: async () => [
        { pubkey: POSITION, account: rpcAccount(positionBytes) },
      ],
    }));
    const program = createMulliganProgram({
      programAddress: PROGRAM,
      rpc: { getProgramAccounts },
    } as unknown as SolanaClient);
    const listed = await program.listPositions({ owner: OWNER, status: 2 });
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({
      address: POSITION,
      data: { side: 1, status: 2 },
    });
    const [programArg, configArg] = getProgramAccounts.mock.calls[0]!;
    expect(programArg).toBe(PROGRAM);
    const filters = (
      configArg as { filters: { memcmp: { offset: bigint; bytes: string } }[] }
    ).filters;
    expect(filters.map((f) => f.memcmp.offset)).toEqual([0n, 8n, 81n]);
    expect(filters[1]!.memcmp.bytes).toBe(OWNER);
    expect(filters[2]!.memcmp.bytes).toBe('3');
  });
});
