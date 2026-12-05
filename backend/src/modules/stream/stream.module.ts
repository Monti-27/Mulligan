import { Global, Module } from '@nestjs/common';
import { STREAM_PUBLISHER } from '../../contracts/index.js';
import { StreamController } from './stream.controller.js';
import { StreamService } from './stream.service.js';

/** Owner: A3. Global: provides STREAM_PUBLISHER to A2 (tx events) and A3 (price, indexer). */
@Global()
@Module({
  controllers: [StreamController],
  providers: [StreamService, { provide: STREAM_PUBLISHER, useExisting: StreamService }],
  exports: [STREAM_PUBLISHER, StreamService],
})
export class StreamModule {}
