import { Module } from '@nestjs/common';
import { PositionsController } from './positions.controller.js';

/** GET /positions?owner and GET /positions/:address. */
@Module({ controllers: [PositionsController] })
export class PositionsModule {}
