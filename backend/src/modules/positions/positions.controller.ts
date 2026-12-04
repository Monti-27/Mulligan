import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import {
  AddressParams,
  ApiRoutes,
  PositionResponse,
  PositionsQuery,
  PositionsResponse,
} from '@mulligan/schemas';
import { z } from 'zod';
import { notFound } from '../../common/api-exception.js';
import { CHAIN_READER, type ChainReader } from '../../contracts/index.js';

@Controller()
export class PositionsController {
  constructor(@Inject(CHAIN_READER) private readonly chain: ChainReader) {}

  @Get(ApiRoutes.positions.path)
  async list(
    @Query({ schema: PositionsQuery }) query: z.infer<typeof PositionsQuery>,
  ): Promise<PositionsResponse> {
    return PositionsResponse.parse({
      positions: await this.chain.listPositionsByOwner(query.owner),
    });
  }

  @Get(ApiRoutes.position.path)
  async one(
    @Param({ schema: AddressParams }) params: z.infer<typeof AddressParams>,
  ) {
    const position = await this.chain.getPosition(params.address);
    if (!position) throw notFound('position_not_found', 'Position not found');
    return PositionResponse.parse(position);
  }
}
