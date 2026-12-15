import { Global, Inject, Injectable, Module, type OnApplicationShutdown } from '@nestjs/common'
import type mysql from 'mysql2/promise'
import { ENTORNO, type Entorno } from '../config/entorno'
import { DB, POOL, crearDb, crearPool } from './conexion'

@Injectable()
class CierrePool implements OnApplicationShutdown {
  constructor(@Inject(POOL) private readonly pool: mysql.Pool) {}
  async onApplicationShutdown() {
    await this.pool.end()
  }
}

@Global()
@Module({
  providers: [
    {
      provide: POOL,
      inject: [ENTORNO],
      useFactory: (env: Entorno) => crearPool(env.DATABASE_URL),
    },
    { provide: DB, inject: [POOL], useFactory: (pool: mysql.Pool) => crearDb(pool) },
    CierrePool,
  ],
  exports: [DB, POOL],
})
export class DatabaseModule {}
