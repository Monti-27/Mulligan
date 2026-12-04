import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
} from '@nestjs/common';
import { ApiRoutes, TxSubmitRequest, TxSubmitResponse } from '@mulligan/schemas';
import { Authed, UserId } from '../auth/authed.decorator.js';
import { TxSubmitService } from './tx-submit.service.js';

@Controller()
export class TxController {
  constructor(
    @Inject(TxSubmitService) private readonly submitter: TxSubmitService,
  ) {}

  @Post(ApiRoutes.txSubmit.path)
  @HttpCode(HttpStatus.OK)
  @Authed()
  async submit(
    @UserId() userId: string,
    @Body({ schema: TxSubmitRequest }) body: TxSubmitRequest,
  ) {
    return TxSubmitResponse.parse(await this.submitter.submit(userId, body));
  }
}
