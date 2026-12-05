import type { Position, PositionStatus } from '@mulligan/schemas';
import { deriveFeedEvents } from './feed-derivation.js';

const SIG = '4'.repeat(88);
const ctx = { signature: SIG, nowS: 1_700_000_999 };

function position(status: PositionStatus, extra: Partial<Position> = {}): Position {
  const opened = status !== 'pending_open' && status !== 'rejected' && status !== 'cancelled';
  return {
    address: 'HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz',
    owner: '7Yh3P3AvKq3n5Yd1WmB1Xq9j6r4xV8sT2uN5cE4kL9fZ',
    market: '11111111111111111111111111111111',
    symbol: 'SOL',
    nonce: '3',
    side: 'short',
    status,
    collateral: '10000000',
    sizeUsd: '50000000',
    leverageX10: 50,
    entryPriceE8: opened ? '15000000000' : null,
    openedAt: opened ? 1_700_000_100 : null,
    mulliganWindowSeconds: 600,
    mulliganUntil: opened ? 1_700_000_700 : null,
    mulliganPremium: '120000',
    mulliganCap: '10000000',
    requestedAt: 1_700_000_099,
    acceptablePriceE8: '14900000000',
    exitPriceE8: null,
    pnl: '0',
    refund: '0',
    feesPaid: '50000',
    closedAt: null,
    rejectReason: null,
    liquidationPriceE8: null,
    ...extra,
  };
}

const kinds = (prev: PositionStatus | null, next: Position) => deriveFeedEvents(prev, next, ctx).map((e) => e.kind);

describe('deriveFeedEvents', () => {
  it('emits opened with the size when a pending open fills', () => {
    const [e] = deriveFeedEvents('pending_open', position('open'), ctx);
    expect(e).toMatchObject({ kind: 'opened', amount: '50000000', txSignature: SIG, createdAt: 1_700_000_100 });
    expect(e?.id).toBe('HsmZJKKrgfQ6w4xTubjBE7VXVPWBP6m6jgKicTxQywcz:opened');
  });

  it('emits nothing for request, rejection, cancellation or a pending close', () => {
    expect(kinds(null, position('pending_open'))).toEqual([]);
    expect(kinds('pending_open', position('rejected', { rejectReason: 'slippage' }))).toEqual([]);
    expect(kinds('pending_open', position('cancelled'))).toEqual([]);
    expect(kinds('open', position('pending_close'))).toEqual([]);
    expect(kinds('pending_close', position('open'))).toEqual([]); // cancelled close
    expect(kinds('open', position('open'))).toEqual([]);
  });

  it('emits closed with pnl, mulliganed with the refund, liquidated with pnl', () => {
    const closed = deriveFeedEvents('pending_close', position('closed', { pnl: '-1200', closedAt: 1_700_000_500 }), ctx);
    expect(closed).toEqual([expect.objectContaining({ kind: 'closed', amount: '-1200', createdAt: 1_700_000_500 })]);

    const mulliganed = deriveFeedEvents('pending_mulligan', position('mulliganed', { pnl: '-3000', refund: '3000' }), ctx);
    expect(mulliganed).toEqual([expect.objectContaining({ kind: 'mulliganed', amount: '3000', createdAt: ctx.nowS })]);

    const liq = deriveFeedEvents('open', position('liquidated', { pnl: '-9000000', refund: '0' }), ctx);
    expect(liq).toEqual([expect.objectContaining({ kind: 'liquidated', amount: '-9000000', txSignature: SIG })]);
  });

  it('back-fills a missed open, without the closing signature', () => {
    const events = deriveFeedEvents(null, position('mulliganed', { refund: '10' }), ctx);
    expect(events.map((e) => [e.kind, e.txSignature])).toEqual([
      ['opened', null],
      ['mulliganed', SIG],
    ]);
    expect(kinds('pending_open', position('closed'))).toEqual(['opened', 'closed']);
  });

  it('does not repeat a terminal event already stored', () => {
    expect(kinds('closed', position('closed'))).toEqual([]);
    expect(kinds('liquidated', position('liquidated'))).toEqual([]);
  });
});
