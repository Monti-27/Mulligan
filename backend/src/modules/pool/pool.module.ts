import { Module } from '@nestjs/common';
import { TxModule } from '../tx/tx.module.js';
import { PoolController } from './pool.controller.js';
import { PoolService } from './pool.service.js';

/** GET /pool, POST /pool/deposit, POST /pool/withdraw. */
@Module({
  imports: [TxModule],
  controllers: [PoolController],
  providers: [PoolService],
})
export class PoolModule {}
