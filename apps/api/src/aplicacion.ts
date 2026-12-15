import 'reflect-metadata'
import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import cookieParser from 'cookie-parser'
import { AppModule } from './app.module'
import { FiltroErrores } from './common/filtro-errores'
import type { Entorno } from './config/entorno'

/** Crea la app con la configuración común (main.ts y pruebas e2e la usan igual). */
export async function crearAplicacion(
  entorno: Entorno,
  opciones: { logger?: false } = {},
): Promise<INestApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.con(entorno), {
    bodyParser: false,
    ...opciones,
  })
  // Las imágenes de anuncios llegan como data URL reducida mientras no haya subida a S3/R2.
  app.useBodyParser('json', { limit: '3mb' })
  if (entorno.CONFIAR_PROXY) app.set('trust proxy', 1)
  app.use(cookieParser())
  app.setGlobalPrefix('api/v1')
  app.enableCors({
    origin: entorno.CORS_ORIGEN.split(',').map((o) => o.trim()),
    credentials: true,
  })
  app.useGlobalFilters(new FiltroErrores())
  app.enableShutdownHooks()
  return app
}
