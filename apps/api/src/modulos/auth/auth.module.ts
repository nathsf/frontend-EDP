import { Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { JwtModule } from '@nestjs/jwt'
import { ENTORNO, type Entorno } from '../../config/entorno'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { GuardiaAuth } from './guardia-auth'

@Module({
  imports: [
    JwtModule.registerAsync({
      global: true,
      inject: [ENTORNO],
      useFactory: (env: Entorno) => ({ secret: env.JWT_SECRETO }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, { provide: APP_GUARD, useClass: GuardiaAuth }],
})
export class AuthModule {}
