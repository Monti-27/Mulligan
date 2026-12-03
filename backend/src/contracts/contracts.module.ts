import { Global, Module } from '@nestjs/common';
import { TxEventBus } from './tx-event-bus.js';

@Global()
@Module({ providers: [TxEventBus], exports: [TxEventBus] })
export class ContractsModule {}
