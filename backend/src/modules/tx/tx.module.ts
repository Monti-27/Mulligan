import { Module } from '@nestjs/common';
import { PendingTxStore } from './pending-tx.store.js';
import { TxBuilderService } from './tx-builder.service.js';
import { TxController } from './tx.controller.js';
import { TxSubmitService } from './tx-submit.service.js';

/** Pending transaction store, builder (used by trade, faucet, pool) and POST /tx/submit. */
@Module({
  controllers: [TxController],
  providers: [PendingTxStore, TxBuilderService, TxSubmitService],
  exports: [TxBuilderService],
})
export class TxModule {}
