import { AccountRole, address, generateKeyPairSigner } from '@solana/kit';
import { TOKEN_PROGRAM_ADDRESS, findAssociatedTokenPda } from '@solana-program/token';
import type { SolanaClient } from '../../contracts/index.js';
import { createPdas } from '../../infra/solana/pdas.js';
import { CodamaWorkerProgram } from './worker-program.codama.js';

const PROGRAM = address('HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz');
const OWNER = address('7Yh3P3AvKq3n5Yd1WmB1Xq9j6r4xV8sT2uN5cE4kL9fZ');
const POSITION = address('9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin');
const MARKET = address('7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU');
const MINT = address('So11111111111111111111111111111111111111112');
const PRICE_UPDATE = address('SysvarC1ock11111111111111111111111111111111');

async function setup() {
  const executorSigner = await generateKeyPairSigner();
  const program = new CodamaWorkerProgram({ programAddress: PROGRAM, executorSigner } as unknown as SolanaClient);
  const pdas = createPdas(PROGRAM);
  const [ownerUsdc] = await findAssociatedTokenPda({ owner: OWNER, mint: MINT, tokenProgram: TOKEN_PROGRAM_ADDRESS });
  const input = { position: POSITION, owner: OWNER, market: MARKET, usdcMint: MINT, priceUpdate: PRICE_UPDATE };
  return { program, pdas, ownerUsdc, input, executor: executorSigner.address };
}

describe('CodamaWorkerProgram', () => {
  it('builds execute_open with the IDL account order, PROGRAM_ID and the owner ATA', async () => {
    const { program, pdas, ownerUsdc, input, executor } = await setup();
    const ix = await program.execute('open', input);
    expect(ix.programAddress).toBe(PROGRAM);
    expect(ix.accounts?.map((a) => a.address)).toEqual([
      executor,
      await pdas.config(),
      MARKET,
      await pdas.pool(),
      await pdas.vault(),
      POSITION,
      await pdas.user(OWNER),
      ownerUsdc,
      PRICE_UPDATE,
      TOKEN_PROGRAM_ADDRESS,
    ]);
    expect(ix.accounts?.[0]?.role).toBe(AccountRole.READONLY_SIGNER);
  });

  it('execute_close carries no user account; liquidate and execute_mulligan do', async () => {
    const { program, pdas, input } = await setup();
    const user = await pdas.user(OWNER);
    const close = await program.execute('close', input);
    const mulligan = await program.execute('mulligan', input);
    const liquidate = await program.liquidate(input);
    expect(close.accounts?.map((a) => a.address)).not.toContain(user);
    expect(close.accounts).toHaveLength(9);
    expect(mulligan.accounts?.[6]?.address).toBe(user);
    expect(liquidate.accounts?.[6]?.address).toBe(user);
  });

  it('builds set_sigma and close_settled', async () => {
    const { program, pdas, executor } = await setup();
    const sigma = await program.setSigma({ market: MARKET, sigmaDailyBps: 345 });
    expect(sigma.accounts?.map((a) => a.address)).toEqual([executor, await pdas.config(), MARKET]);
    const settle = await program.closeSettled({ position: POSITION, rentPayer: OWNER });
    expect(settle.accounts?.map((a) => a.address)).toEqual([executor, await pdas.config(), POSITION, OWNER]);
  });
});
