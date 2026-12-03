import { Module } from '@nestjs/common';
import { ContractsModule } from './contracts/index.js';
import { AppConfigModule } from './config/config.module.js';
import { SolanaModule } from './infra/solana/solana.module.js';
import { RedisModule } from './infra/redis/redis.module.js';
import { DbModule } from './db/db.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { MarketsModule } from './modules/markets/markets.module.js';
import { PositionsModule } from './modules/positions/positions.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { TradeModule } from './modules/trade/trade.module.js';
import { TxModule } from './modules/tx/tx.module.js';
import { FaucetModule } from './modules/faucet/faucet.module.js';
import { PoolModule } from './modules/pool/pool.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { PriceModule } from './modules/price/price.module.js';
import { ExecutorModule } from './modules/executor/executor.module.js';
import { KeeperModule } from './modules/keeper/keeper.module.js';
import { IndexerModule } from './modules/indexer/indexer.module.js';
import { FeedModule } from './modules/feed/feed.module.js';
import { StreamModule } from './modules/stream/stream.module.js';

/**
 * Root module. Owner: coordinator. Order matters only for globals: config, contracts and
 * infra first. A2 and A3 fill the modules; do not add or remove imports here (write NOTES).
 */
@Module({
  imports: [
    AppConfigModule,
    ContractsModule,
    SolanaModule,
    RedisModule,
    DbModule,
    AuthModule,
    MarketsModule,
    PositionsModule,
    UsersModule,
    TradeModule,
    TxModule,
    FaucetModule,
    PoolModule,
    HealthModule,
    PriceModule,
    ExecutorModule,
    KeeperModule,
    IndexerModule,
    FeedModule,
    StreamModule,
  ],
})
export class AppModule {}
