/**
 * Aplica las migraciones de db/migrations. Con --reiniciar borra la base antes (solo desarrollo).
 *   pnpm --filter @escuela/api db:migrate
 */
import { fileURLToPath } from 'node:url'
import { migrate } from 'drizzle-orm/mysql2/migrator'
import mysql from 'mysql2/promise'
import { cargarArchivoEnv } from '../config/entorno'
import { crearDb, crearPool, opcionesConexion } from './conexion'

export const CARPETA_MIGRACIONES = fileURLToPath(
  new URL('../../../../db/migrations', import.meta.url),
)

export async function reiniciarBase(url: string) {
  const u = new URL(url)
  const nombre = u.pathname.slice(1)
  u.pathname = '/'
  const conn = await mysql.createConnection(opcionesConexion(u.toString()))
  await conn.query(`DROP DATABASE IF EXISTS \`${nombre}\``)
  await conn.query(`CREATE DATABASE \`${nombre}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`)
  await conn.end()
}

export async function migrar(url: string) {
  const pool = crearPool(url)
  try {
    await migrate(crearDb(pool), { migrationsFolder: CARPETA_MIGRACIONES })
  } finally {
    await pool.end()
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  cargarArchivoEnv()
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('Falta DATABASE_URL')
  if (process.argv.includes('--reiniciar')) {
    if (process.env.NODE_ENV === 'production')
      throw new Error('No se reinicia la base en producción')
    await reiniciarBase(url)
    console.log('Base reiniciada')
  }
  await migrar(url)
  console.log('Migraciones aplicadas')
}
