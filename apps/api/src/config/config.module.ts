import { type DynamicModule, Global, Module } from '@nestjs/common'
import { ENTORNO, type Entorno } from './entorno'

@Global()
@Module({})
export class ConfigModule {
  static con(entorno: Entorno): DynamicModule {
    return {
      module: ConfigModule,
      providers: [{ provide: ENTORNO, useValue: entorno }],
      exports: [ENTORNO],
    }
  }
}
