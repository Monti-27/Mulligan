import {
  type Address,
  type Base58EncodedBytes,
  createNoopSigner,
  type Decoder,
  fetchEncodedAccount,
  getBase58Decoder,
  type GetProgramAccountsMemcmpFilter,
  type ReadonlyUint8Array,
} from '@solana/kit';
import {
  ASSOCIATED_TOKEN_PROGRAM_ADDRESS,
  findAssociatedTokenPda,
  TOKEN_PROGRAM_ADDRESS,
} from '@solana-program/token';
import {
  CONFIG_DISCRIMINATOR,
  getCancelRequestInstruction,
  getConfigDecoder,
  getFaucetInstruction,
  getLpDepositInstruction,
  getLpWithdrawInstruction,
  getMarketDecoder,
  getPoolDecoder,
  getPositionDecoder,
  getRequestCloseInstruction,
  getRequestOpenInstruction,
  getRequestMulliganInstruction,
  getUserAccountDecoder,
  MARKET_DISCRIMINATOR,
  POOL_DISCRIMINATOR,
  POSITION_DISCRIMINATOR,
  USER_ACCOUNT_DISCRIMINATOR,
} from '@mulligan/sdk';
import type { SolanaClient } from '../../contracts/index.js';
import { createPdas } from './pdas.js';
import type {
  DecodedConfig,
  DecodedMarket,
  DecodedPool,
  DecodedPosition,
  DecodedUserAccount,
  MulliganProgram,
  WithAddress,
} from './program-types.js';

/** SPEC 3.2 byte offsets of Position (owner after the 8-byte discriminator, status at 81). */
const POSITION_OWNER_OFFSET = 8n;
const POSITION_STATUS_OFFSET = 81n;

const base58 = getBase58Decoder();
const memcmp = (
  offset: bigint,
  bytes: ReadonlyUint8Array | string,
): GetProgramAccountsMemcmpFilter => ({
  memcmp: {
    offset,
    bytes: (typeof bytes === 'string'
      ? bytes
      : base58.decode(bytes)) as Base58EncodedBytes,
    encoding: 'base58',
  },
});

/**
 * The only file that touches the Codama client from @mulligan/sdk. Builders use the synchronous
 * variants with every account passed explicitly (PDAs from SPEC 3.1 seeds, the user's USDC
 * and LP associated token accounts), so nothing depends on IDL PDA resolution.
 */
export function createMulliganProgram(solana: SolanaClient): MulliganProgram {
  const { rpc, programAddress, gasSigner } = solana;
  const pdas = createPdas(programAddress);
  const config = { programAddress };
  const ata = async (owner: Address, mint: Address) =>
    (
      await findAssociatedTokenPda({
        owner,
        mint,
        tokenProgram: TOKEN_PROGRAM_ADDRESS,
      })
    )[0];

  async function fetchOne<T>(
    address: Address,
    discriminator: ReadonlyUint8Array,
    decoder: Decoder<T>,
  ) {
    const account = await fetchEncodedAccount(rpc, address);
    if (!account.exists || account.programAddress !== programAddress)
      return null;
    if (!startsWith(account.data, discriminator)) return null;
    return decoder.decode(account.data);
  }

  async function listAll<T>(
    discriminator: ReadonlyUint8Array,
    decoder: Decoder<T>,
    filters: GetProgramAccountsMemcmpFilter[] = [],
  ): Promise<WithAddress<T>[]> {
    const accounts = await rpc
      .getProgramAccounts(programAddress, {
        encoding: 'base64',
        commitment: 'confirmed',
        filters: [memcmp(0n, discriminator), ...filters],
      })
      .send();
    return accounts.map(({ pubkey, account }) => ({
      address: pubkey,
      data: decoder.decode(Buffer.from(account.data[0], 'base64')),
    }));
  }

  return {
    address: programAddress,

    fetchConfig: async (): Promise<DecodedConfig | null> =>
      fetchOne(await pdas.config(), CONFIG_DISCRIMINATOR, getConfigDecoder()),

    fetchPool: async (): Promise<WithAddress<DecodedPool> | null> => {
      const address = await pdas.pool();
      const data = await fetchOne(
        address,
        POOL_DISCRIMINATOR,
        getPoolDecoder(),
      );
      return data ? { address, data } : null;
    },

    fetchMarket: (address): Promise<DecodedMarket | null> =>
      fetchOne(address, MARKET_DISCRIMINATOR, getMarketDecoder()),

    listMarkets: (): Promise<WithAddress<DecodedMarket>[]> =>
      listAll(MARKET_DISCRIMINATOR, getMarketDecoder()),

    fetchUserAccount: async (owner): Promise<DecodedUserAccount | null> =>
      fetchOne(
        await pdas.user(owner),
        USER_ACCOUNT_DISCRIMINATOR,
        getUserAccountDecoder(),
      ),

    fetchPosition: (address): Promise<DecodedPosition | null> =>
      fetchOne(address, POSITION_DISCRIMINATOR, getPositionDecoder()),

    listPositions: ({
      owner,
      status,
    }): Promise<WithAddress<DecodedPosition>[]> =>
      listAll(POSITION_DISCRIMINATOR, getPositionDecoder(), [
        ...(owner ? [memcmp(POSITION_OWNER_OFFSET, owner)] : []),
        ...(status !== undefined
          ? [memcmp(POSITION_STATUS_OFFSET, Uint8Array.of(status))]
          : []),
      ]),

    async requestOpen(input) {
      return getRequestOpenInstruction(
        {
          owner: createNoopSigner(input.owner),
          rentPayer: gasSigner,
          config: await pdas.config(),
          market: input.market,
          pool: await pdas.pool(),
          vault: await pdas.vault(),
          userAccount: await pdas.user(input.owner),
          position: input.position,
          ownerUsdc: await ata(input.owner, input.usdcMint),
          tokenProgram: TOKEN_PROGRAM_ADDRESS,
          nonce: input.nonce,
          side: input.side,
          collateral: input.collateral,
          leverageX10: input.leverageX10,
          mulliganWindowIndex: input.mulliganWindowIndex,
          acceptablePrice: input.acceptablePrice,
        },
        config,
      );
    },

    async requestClose(input) {
      return getRequestCloseInstruction(
        {
          owner: createNoopSigner(input.owner),
          position: input.position,
          acceptablePrice: input.acceptablePrice,
        },
        config,
      );
    },

    async requestMulligan(input) {
      return getRequestMulliganInstruction(
        { owner: createNoopSigner(input.owner), position: input.position },
        config,
      );
    },

    async cancelRequest(input) {
      return getCancelRequestInstruction(
        {
          owner: createNoopSigner(input.owner),
          config: await pdas.config(),
          pool: await pdas.pool(),
          vault: await pdas.vault(),
          position: input.position,
          ownerUsdc: await ata(input.owner, input.usdcMint),
          tokenProgram: TOKEN_PROGRAM_ADDRESS,
        },
        config,
      );
    },

    async faucet(input) {
      return getFaucetInstruction(
        {
          owner: createNoopSigner(input.owner),
          rentPayer: gasSigner,
          config: await pdas.config(),
          userAccount: await pdas.user(input.owner),
          usdcMint: input.usdcMint,
          mintAuthority: await pdas.mintAuthority(),
          ownerUsdc: await ata(input.owner, input.usdcMint),
          tokenProgram: TOKEN_PROGRAM_ADDRESS,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ADDRESS,
        },
        config,
      );
    },

    async lpDeposit(input) {
      return getLpDepositInstruction(
        {
          owner: createNoopSigner(input.owner),
          rentPayer: gasSigner,
          config: await pdas.config(),
          pool: await pdas.pool(),
          vault: await pdas.vault(),
          lpMint: input.lpMint,
          ownerUsdc: await ata(input.owner, input.usdcMint),
          ownerLp: await ata(input.owner, input.lpMint),
          tokenProgram: TOKEN_PROGRAM_ADDRESS,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ADDRESS,
          amount: input.amount,
        },
        config,
      );
    },

    async lpWithdraw(input) {
      return getLpWithdrawInstruction(
        {
          owner: createNoopSigner(input.owner),
          rentPayer: gasSigner,
          config: await pdas.config(),
          pool: await pdas.pool(),
          vault: await pdas.vault(),
          lpMint: input.lpMint,
          usdcMint: input.usdcMint,
          ownerUsdc: await ata(input.owner, input.usdcMint),
          ownerLp: await ata(input.owner, input.lpMint),
          tokenProgram: TOKEN_PROGRAM_ADDRESS,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ADDRESS,
          shares: input.shares,
        },
        config,
      );
    },
  };
}

function startsWith(
  data: ReadonlyUint8Array,
  prefix: ReadonlyUint8Array,
): boolean {
  if (data.length < prefix.length) return false;
  for (let i = 0; i < prefix.length; i++)
    if (data[i] !== prefix[i]) return false;
  return true;
}
