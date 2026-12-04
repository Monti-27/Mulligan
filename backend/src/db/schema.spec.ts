import { FeedEventKind, PositionStatus, Side } from '@mulligan/schemas';
import { FEED_EVENT_KINDS, POSITION_STATUSES, SIDES } from './schema.js';

describe('db enums', () => {
  it('match the shared Zod enums value for value, in order', () => {
    expect([...SIDES]).toEqual(Side.options);
    expect([...POSITION_STATUSES]).toEqual(PositionStatus.options);
    expect([...FEED_EVENT_KINDS]).toEqual(FeedEventKind.options);
  });
});
