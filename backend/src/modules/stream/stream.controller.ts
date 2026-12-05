import { BadRequestException, Controller, type MessageEvent, Query, Sse } from '@nestjs/common';
import type { Observable } from 'rxjs';
import { STREAM_PATH, StreamQuery, parseChannels, type StreamChannel } from '@mulligan/schemas';
import type { z } from 'zod';
import { StreamService } from './stream.service.js';

/** Validation runs in the global StandardSchemaValidationPipe (A2, common/http-setup.ts). */
@Controller()
export class StreamController {
  constructor(private readonly stream: StreamService) {}

  /** GET /stream?channels=price:SOL,positions:<owner>,feed,pool. Public data only, no auth. */
  @Sse(STREAM_PATH.slice(1))
  open(
    @Query({ schema: StreamQuery })
    query: z.infer<typeof StreamQuery>,
  ): Observable<MessageEvent> {
    return this.stream.subscribe(toChannels(query.channels));
  }
}

function toChannels(raw: string): StreamChannel[] {
  let channels: StreamChannel[];
  try {
    channels = parseChannels(raw);
  } catch {
    throw new BadRequestException('channels must be price:<SYMBOL>, positions:<owner>, feed or pool');
  }
  if (channels.length === 0) throw new BadRequestException('channels is empty');
  return channels;
}
