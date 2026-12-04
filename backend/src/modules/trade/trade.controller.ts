import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
} from '@nestjs/common';
import {
  ApiRoutes,
  CloseRequest,
  OpenRequest,
  PositionActionRequest,
  QuoteRequest,
} from '@mulligan/schemas';
import { Authed, UserId } from '../auth/authed.decorator.js';
import { TradeService } from './trade.service.js';

@Controller()
export class TradeController {
  constructor(@Inject(TradeService) private readonly trade: TradeService) {}

  @Post(ApiRoutes.quote.path)
  @HttpCode(HttpStatus.OK)
  quote(@Body({ schema: QuoteRequest }) body: QuoteRequest) {
    return this.trade.quote(body);
  }

  @Post(ApiRoutes.open.path)
  @HttpCode(HttpStatus.OK)
  @Authed({ rateLimit: 'trades' })
  open(
    @UserId() userId: string,
    @Body({ schema: OpenRequest }) body: OpenRequest,
  ) {
    return this.trade.open(userId, body);
  }

  @Post(ApiRoutes.close.path)
  @HttpCode(HttpStatus.OK)
  @Authed({ rateLimit: 'trades' })
  close(
    @UserId() userId: string,
    @Body({ schema: CloseRequest }) body: CloseRequest,
  ) {
    return this.trade.close(userId, body);
  }

  @Post(ApiRoutes.mulligan.path)
  @HttpCode(HttpStatus.OK)
  @Authed({ rateLimit: 'trades' })
  mulligan(
    @UserId() userId: string,
    @Body({ schema: PositionActionRequest }) body: PositionActionRequest,
  ) {
    return this.trade.mulligan(userId, body);
  }

  @Post(ApiRoutes.cancel.path)
  @HttpCode(HttpStatus.OK)
  @Authed({ rateLimit: 'trades' })
  cancel(
    @UserId() userId: string,
    @Body({ schema: PositionActionRequest }) body: PositionActionRequest,
  ) {
    return this.trade.cancel(userId, body);
  }
}
