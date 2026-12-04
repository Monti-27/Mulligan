import { Module } from '@nestjs/common';
import { TxModule } from '../tx/tx.module.js';
import { TradeController } from './trade.controller.js';
import { TradeService } from './trade.service.js';

/** POST /trade/quote, /trade/open, /trade/close, /trade/mulligan, /trade/cancel. */
@Module({
  imports: [TxModule],
  controllers: [TradeController],
  providers: [TradeService],
})
export class TradeModule {}
