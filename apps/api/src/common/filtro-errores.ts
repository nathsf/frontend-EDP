import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common'
import type { ApiErrorBody, CodigoError } from '@escuela/shared'
import type { Response } from 'express'
import { ErrorApi, desdeErrorMysql } from './errores'

const CODIGO_POR_ESTADO: Record<number, CodigoError> = {
  400: 'VALIDACION',
  401: 'NO_AUTENTICADO',
  403: 'SIN_PERMISO',
  404: 'NO_ENCONTRADO',
  409: 'REGLA_NEGOCIO',
  413: 'VALIDACION',
  422: 'VALIDACION',
}

/** Toda respuesta de error tiene la forma `{ codigo, mensaje, detalles? }`. */
@Catch()
export class FiltroErrores implements ExceptionFilter {
  private readonly log = new Logger('API')

  catch(error: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>()
    const { status, cuerpo } = this.traducir(error)
    if (status >= 500) this.log.error(error)
    res.status(status).json(cuerpo)
  }

  private traducir(error: unknown): { status: number; cuerpo: ApiErrorBody } {
    if (error instanceof ErrorApi) {
      return {
        status: error.status,
        cuerpo: { codigo: error.codigo, mensaje: error.message, detalles: error.detalles },
      }
    }
    const mysql = desdeErrorMysql(error)
    if (mysql) return this.traducir(mysql)
    if (error instanceof HttpException) {
      const status = error.getStatus()
      const mensaje =
        status === 404
          ? 'Ruta no encontrada'
          : status === 413
            ? 'El contenido enviado es demasiado grande'
            : error.message
      return {
        status,
        cuerpo: { codigo: CODIGO_POR_ESTADO[status] ?? 'ERROR_INTERNO', mensaje },
      }
    }
    return {
      status: 500,
      cuerpo: {
        codigo: 'ERROR_INTERNO',
        mensaje: 'Ocurrió un error inesperado. Intenta de nuevo.',
      },
    }
  }
}
