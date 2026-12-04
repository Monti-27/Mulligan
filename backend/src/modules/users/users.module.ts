import { Module } from '@nestjs/common';
import { UsersController } from './users.controller.js';

/** GET /users/:wallet with USDC and LP balances. */
@Module({ controllers: [UsersController] })
export class UsersModule {}
