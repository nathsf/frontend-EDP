/**
 * Llamadas a los procedimientos almacenados (db/procedimientos.md). No abren transacciones,
 * por eso reciben la del llamador: los bloqueos duran hasta que esta termina. Conviene que
 * el procedimiento sea lo primero de la transacción, para que lea datos al día tras bloquear.
 */
import type { EstadoMatricula } from '@escuela/shared'
import { type SQL, sql } from 'drizzle-orm'
import { desdeErrorMysql } from '../common/errores'
import type { Tx } from './conexion'

async function llamar(tx: Tx, llamada: SQL) {
  try {
    await tx.execute(llamada)
  } catch (e) {
    throw desdeErrorMysql(e) ?? e
  }
}

/** Lee el parámetro OUT, que queda en una variable de la misma conexión. */
async function idDeSalida(tx: Tx): Promise<number> {
  const [filas] = await tx.execute(sql`SELECT @p_id AS id`)
  return Number((filas as unknown as { id: number }[])[0]!.id)
}

/** Devuelve el id de la matrícula nueva o reactivada. */
export async function matricularEstudiante(
  tx: Tx,
  d: { idEstudiante: number; idCurso: number; porAdmin: boolean },
) {
  await llamar(
    tx,
    sql`CALL sp_matricular_estudiante(${d.idEstudiante}, ${d.idCurso}, ${d.porAdmin}, @p_id)`,
  )
  return idDeSalida(tx)
}

export const cambiarEstadoMatricula = (tx: Tx, idMatricula: number, nuevo: EstadoMatricula) =>
  llamar(tx, sql`CALL sp_cambiar_estado_matricula(${idMatricula}, ${nuevo})`)

export const finalizarMatricula = (tx: Tx, idMatricula: number, notaFinal: number) =>
  llamar(tx, sql`CALL sp_finalizar_matricula(${idMatricula}, ${notaFinal}, @p_resultado)`)

export const publicarCurso = (tx: Tx, idCurso: number) =>
  llamar(tx, sql`CALL sp_publicar_curso(${idCurso})`)

export const cancelarCurso = (tx: Tx, idCurso: number) =>
  llamar(tx, sql`CALL sp_cancelar_curso(${idCurso})`)

/** Devuelve el id del intento nuevo, o del que sigue en curso. */
export async function registrarIntento(tx: Tx, idEvaluacion: number, idMatricula: number) {
  await llamar(tx, sql`CALL sp_registrar_intento(${idEvaluacion}, ${idMatricula}, @p_id)`)
  return idDeSalida(tx)
}
