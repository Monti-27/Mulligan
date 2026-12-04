import { Module } from '@nestjs/common';
import { TxModule } from '../tx/tx.module.js';
import { FaucetController } from './faucet.controller.js';
import { FaucetService } from './faucet.service.js';

/** POST /faucet. */
@Module({
  imports: [TxModule],
  controllers: [FaucetController],
  providers: [FaucetService],
})
export class FaucetModule {}
