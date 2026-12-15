import { drizzle } from 'drizzle-orm/mysql2'
import mysql from 'mysql2/promise'
import * as schema from './schema'

/**
 * MySQL 8 usa caching_sha2_password. En una base local (o el contenedor de docker compose)
 * se permite pedir la llave pública; en un servidor remoto se debe conectar por TLS.
 */
export function opcionesConexion(url: string) {
  const host = new URL(url).hostname
  const local = ['localhost', '127.0.0.1', '::1', 'mysql'].includes(host)
  return { uri: url, ...(local ? { allowPublicKeyRetrieval: true } : {}) }
}

export function crearPool(url: string) {
  return mysql.createPool({
    ...opcionesConexion(url),
    timezone: 'Z', // todo en UTC; el frontend convierte a hora de Lima
    dateStrings: ['DATE'],
    connectionLimit: 10,
    decimalNumbers: true,
  })
}

export function crearDb(pool: mysql.Pool) {
  return drizzle({ client: pool, schema, mode: 'default' })
}

export type Db = ReturnType<typeof crearDb>
/** Transacción o conexión normal: los servicios aceptan cualquiera de las dos. */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
export type DbOTx = Db | Tx

export const DB = Symbol('DB')
export const POOL = Symbol('POOL')
