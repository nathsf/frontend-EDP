/**
 * Procedimientos almacenados llamados directamente en MySQL, sin pasar por el API.
 * Cada caso se revierte, así que todos parten de los datos de ejemplo.
 * Necesita DATABASE_URL_PRUEBAS.
 */
import type mysql from 'mysql2/promise'
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { crearPool } from '../src/database/conexion'
import { migrar, reiniciarBase } from '../src/database/migrar'
import { sembrar } from '../src/database/semilla'

const URL_PRUEBAS = process.env.DATABASE_URL_PRUEBAS

// Datos de ejemplo: curso 2 (BIM-2, pide BIM-1), 3 (ACAD-2D, cupo 3 con 2 activas),
// 5 (MSP-OBRA, borrador sin contenido). Matrícula 4: estudiante 1 activo en el curso 2.
describe.skipIf(!URL_PRUEBAS)('Procedimientos almacenados (MySQL)', () => {
  let pool: mysql.Pool
  let c: mysql.PoolConnection

  const filas = async (sql: string, valores: unknown[] = []) =>
    (await c.query<RowDataPacket[]>(sql, valores))[0]
  const llamar = (sql: string) => c.query<ResultSetHeader>(`CALL ${sql}`)
  const salida = async () => (await filas('SELECT @s AS valor'))[0]!.valor
  const estadoDe = async (idMatricula: number) =>
    (await filas('SELECT estado FROM matriculas WHERE id_matricula = ?', [idMatricula]))[0]!.estado

  beforeAll(async () => {
    await reiniciarBase(URL_PRUEBAS!)
    await migrar(URL_PRUEBAS!)
    await sembrar(URL_PRUEBAS!)
    pool = crearPool(URL_PRUEBAS!)
  })
  afterAll(async () => {
    await pool?.end()
  })
  beforeEach(async () => {
    c = await pool.getConnection()
    await c.beginTransaction()
  })
  afterEach(async () => {
    await c.rollback()
    c.release()
  })

  describe('sp_matricular_estudiante', () => {
    it('matricula, devuelve el id y guarda la fecha en UTC', async () => {
      await llamar('sp_matricular_estudiante(1, 3, FALSE, @s)')
      const [m] = await filas('SELECT * FROM matriculas WHERE id_matricula = ?', [await salida()])
      expect(m).toMatchObject({ id_estudiante: 1, id_curso: 3, estado: 'ACTIVA' })
      expect(Math.abs(Date.now() - m!.fecha_matricula.getTime())).toBeLessThan(60_000)
    })

    it('rechaza cupo lleno, prerrequisitos, duplicados y datos que no existen', async () => {
      await llamar('sp_matricular_estudiante(1, 3, FALSE, @s)')
      await expect(llamar('sp_matricular_estudiante(4, 3, FALSE, @s)')).rejects.toMatchObject({
        sqlState: '45001',
      })
      await expect(llamar('sp_matricular_estudiante(2, 2, FALSE, @s)')).rejects.toMatchObject({
        sqlState: '45002',
        sqlMessage: 'El estudiante no ha aprobado los cursos prerrequisito (BIM-1)',
      })
      await expect(llamar('sp_matricular_estudiante(1, 2, FALSE, @s)')).rejects.toMatchObject({
        sqlState: '45409',
        sqlMessage: 'Ya estás matriculado en este curso',
      })
      await expect(llamar('sp_matricular_estudiante(1, 999, FALSE, @s)')).rejects.toMatchObject({
        sqlState: '45404',
      })
      await expect(llamar('sp_matricular_estudiante(999, 3, TRUE, @s)')).rejects.toMatchObject({
        sqlState: '45404',
      })
    })

    it('un borrador solo lo matricula el administrador', async () => {
      await c.query("UPDATE cursos SET estado = 'BORRADOR' WHERE id_curso = 4")
      await expect(llamar('sp_matricular_estudiante(1, 4, FALSE, @s)')).rejects.toMatchObject({
        sqlState: '45000',
        sqlMessage: 'El curso no está abierto a matrícula',
      })
      await llamar('sp_matricular_estudiante(1, 4, TRUE, @s)')
      expect(await salida()).toBeGreaterThan(0)
    })

    it('reactiva la matrícula retirada en vez de crear otra', async () => {
      await llamar("sp_cambiar_estado_matricula(4, 'RETIRADA')")
      await llamar('sp_matricular_estudiante(1, 2, FALSE, @s)')
      expect(await salida()).toBe(4)
      expect(await estadoDe(4)).toBe('ACTIVA')
    })
  })

  describe('sp_cambiar_estado_matricula', () => {
    it('solo acepta las transiciones permitidas', async () => {
      await llamar("sp_cambiar_estado_matricula(4, 'SUSPENDIDA')")
      expect(await estadoDe(4)).toBe('SUSPENDIDA')
      await expect(llamar("sp_cambiar_estado_matricula(4, 'RETIRADA')")).rejects.toMatchObject({
        sqlState: '45000',
        sqlMessage: 'No se puede pasar de SUSPENDIDA a RETIRADA',
      })
      await expect(llamar('sp_cambiar_estado_matricula(4, NULL)')).rejects.toMatchObject({
        sqlState: '45000',
      })
      await expect(llamar("sp_cambiar_estado_matricula(5, 'FINALIZADA')")).rejects.toMatchObject({
        sqlState: '45000',
      })
    })

    it('reactivar vuelve a validar el cupo', async () => {
      await llamar("sp_cambiar_estado_matricula(4, 'SUSPENDIDA')")
      await c.query('UPDATE cursos SET capacidad_maxima = 1 WHERE id_curso = 2')
      await expect(llamar("sp_cambiar_estado_matricula(4, 'ACTIVA')")).rejects.toMatchObject({
        sqlState: '45001',
      })
      expect(await estadoDe(4)).toBe('SUSPENDIDA')
    })

    it('dos reactivaciones simultáneas no pasan el cupo', async () => {
      // Necesita datos confirmados: dos conexiones compiten por la única vacante.
      const preparar = (capacidad: number, estado: string) =>
        Promise.all([
          pool.query('UPDATE cursos SET capacidad_maxima = ? WHERE id_curso = 2', [capacidad]),
          pool.query('UPDATE matriculas SET estado = ? WHERE id_curso = 2', [estado]),
        ])
      await preparar(1, 'SUSPENDIDA')
      try {
        const reactivar = async (id: number) => {
          const otra = await pool.getConnection()
          try {
            await otra.beginTransaction()
            await otra.query("CALL sp_cambiar_estado_matricula(?, 'ACTIVA')", [id])
            await otra.commit()
            return 'ok'
          } catch (e) {
            await otra.rollback()
            return (e as { sqlState: string }).sqlState
          } finally {
            otra.release()
          }
        }
        const rs = await Promise.all([reactivar(4), reactivar(5)])
        expect(rs.sort()).toEqual(['45001', 'ok'])
      } finally {
        await preparar(25, 'ACTIVA')
      }
    })
  })

  describe('sp_finalizar_matricula', () => {
    it('calcula el resultado con la nota aprobatoria y permite corregirla', async () => {
      await llamar('sp_finalizar_matricula(4, 12, @s)')
      expect(await salida()).toBe('APROBADO')
      await llamar('sp_finalizar_matricula(4, 11.99, @s)')
      expect(await salida()).toBe('DESAPROBADO')
      const [m] = await filas('SELECT * FROM matriculas WHERE id_matricula = 4')
      expect(m).toMatchObject({ estado: 'FINALIZADA', resultado: 'DESAPROBADO', nota_final: 11.99 })
    })

    it('rechaza notas fuera de rango y matrículas suspendidas', async () => {
      for (const nota of ['20.5', '-1', 'NULL']) {
        await expect(llamar(`sp_finalizar_matricula(4, ${nota}, @s)`)).rejects.toMatchObject({
          sqlMessage: 'La nota final va de 0 a 20',
        })
      }
      await llamar("sp_cambiar_estado_matricula(4, 'SUSPENDIDA')")
      await expect(llamar('sp_finalizar_matricula(4, 15, @s)')).rejects.toMatchObject({
        sqlMessage: 'Solo se finalizan matrículas activas',
      })
    })
  })

  describe('sp_publicar_curso y sp_cancelar_curso', () => {
    it('publica solo cuando el curso está completo', async () => {
      await c.query('DELETE FROM curso_docentes WHERE id_curso = 5')
      await c.query('DELETE FROM modulos WHERE id_curso = 5')
      await expect(llamar('sp_publicar_curso(5)')).rejects.toMatchObject({
        sqlMessage:
          'Para publicar falta: un docente responsable, al menos un módulo, al menos una lección',
      })
      await c.query('INSERT INTO curso_docentes VALUES (5, 1, TRUE)')
      const [mod] = await c.query<ResultSetHeader>(
        "INSERT INTO modulos (id_curso, titulo, orden) VALUES (5, 'Módulo 1', 1)",
      )
      await expect(llamar('sp_publicar_curso(5)')).rejects.toMatchObject({
        sqlMessage: 'Para publicar falta: al menos una lección',
      })
      await c.query(
        "INSERT INTO lecciones (id_modulo, titulo, tipo, orden) VALUES (?, 'Inicio', 'TEXTO', 1)",
        [mod.insertId],
      )
      await llamar('sp_publicar_curso(5)')
      const [curso] = await filas('SELECT estado FROM cursos WHERE id_curso = 5')
      expect(curso!.estado).toBe('PUBLICADO')
      await expect(llamar('sp_publicar_curso(5)')).rejects.toMatchObject({ sqlState: '45000' })
    })

    it('no cancela dos veces ni un curso terminado', async () => {
      await llamar('sp_cancelar_curso(3)')
      await expect(llamar('sp_cancelar_curso(3)')).rejects.toMatchObject({ sqlState: '45000' })
      await expect(llamar('sp_cancelar_curso(1)')).rejects.toMatchObject({ sqlState: '45000' })
      await expect(llamar('sp_cancelar_curso(999)')).rejects.toMatchObject({ sqlState: '45404' })
    })
  })

  describe('sp_registrar_intento', () => {
    it('abre el intento, devuelve el que sigue en curso y corta al agotarlos', async () => {
      // La matrícula 5 ya usó 1 de los 2 intentos de la evaluación 1.
      await llamar('sp_registrar_intento(1, 5, @s)')
      const id = await salida()
      const [i] = await filas('SELECT * FROM intentos WHERE id_intento = ?', [id])
      expect(i).toMatchObject({ numero_intento: 2, estado: 'EN_CURSO' })
      await llamar('sp_registrar_intento(1, 5, @s)')
      expect(await salida()).toBe(id)
      await c.query("UPDATE intentos SET estado = 'ENTREGADO' WHERE id_intento = ?", [id])
      await expect(llamar('sp_registrar_intento(1, 5, @s)')).rejects.toMatchObject({
        sqlState: '45003',
      })
    })

    it('valida publicación, horario, curso y estado de la matrícula', async () => {
      const falla = (args: string, mensaje: string) =>
        expect(llamar(`sp_registrar_intento(${args}, @s)`)).rejects.toMatchObject({
          sqlMessage: mensaje,
        })
      await falla('2, 4', 'La evaluación no está publicada')
      await falla('1, 6', 'La evaluación no es del curso de la matrícula')
      await c.query(
        'UPDATE evaluaciones SET fecha_inicio = UTC_TIMESTAMP(3) - INTERVAL 2 DAY, fecha_fin = UTC_TIMESTAMP(3) - INTERVAL 1 DAY WHERE id_evaluacion = 1',
      )
      await falla('1, 4', 'La evaluación está fuera de horario')
      await llamar("sp_cambiar_estado_matricula(4, 'SUSPENDIDA')")
      await falla('1, 4', 'La matrícula no está activa')
    })
  })
})
