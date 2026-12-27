/**
 * Carga los mismos datos de ejemplo que usa el API simulado del frontend
 * (apps/web/src/mocks/datos.ts), así la demo se ve igual con el API real.
 *   pnpm --filter @escuela/api db:reset   (borra, migra y siembra)
 */
import { fileURLToPath } from 'node:url'
import * as argon2 from 'argon2'
import { count } from 'drizzle-orm'
import { crearDbInicial, PASSWORD_DEMO } from '../../../web/src/mocks/datos'
import { cargarArchivoEnv } from '../config/entorno'
import { crearDb, crearPool } from './conexion'
import * as t from './schema'

const fecha = (s: string) => new Date(s)
const fechaONula = (s: string | null) => (s ? new Date(s) : null)

export async function sembrar(url: string) {
  const pool = crearPool(url)
  const db = crearDb(pool)
  try {
    const [r] = await db.select({ n: count() }).from(t.usuarios)
    if (r?.n) throw new Error('La base ya tiene datos. Usa db:reset para empezar de cero.')
    const d = crearDbInicial()
    const hash = await argon2.hash(PASSWORD_DEMO)

    await db.transaction(async (tx) => {
      await tx.insert(t.tiposDocumento).values(d.tiposDocumento)
      await tx.insert(t.programas).values(d.programas)
      await tx.insert(t.usuarios).values(
        d.usuarios.map(({ password: _p, roles: _r, ultimoAcceso, ...u }) => ({
          ...u,
          passwordHash: hash,
          ultimoAcceso: fechaONula(ultimoAcceso),
        })),
      )
      await tx
        .insert(t.usuarioRoles)
        .values(d.usuarios.flatMap((u) => u.roles.map((rol) => ({ idUsuario: u.idUsuario, rol }))))
      await tx.insert(t.docentes).values(d.docentes)
      await tx.insert(t.estudiantes).values(d.estudiantes)
      await tx
        .insert(t.cursos)
        .values(d.cursos.map(({ prerrequisitos: _p, docentes: _d, ...c }) => c))
      const asignaciones = d.cursos.flatMap((c) =>
        c.docentes.map((x) => ({ idCurso: c.idCurso, ...x })),
      )
      if (asignaciones.length) await tx.insert(t.cursoDocentes).values(asignaciones)
      const requisitos = d.cursos.flatMap((c) =>
        c.prerrequisitos.map((idCursoRequisito) => ({ idCurso: c.idCurso, idCursoRequisito })),
      )
      if (requisitos.length) await tx.insert(t.cursoPrerrequisitos).values(requisitos)
      await tx.insert(t.modulos).values(d.modulos)
      await tx.insert(t.lecciones).values(d.lecciones.map(({ idCurso: _c, ...l }) => l))
      await tx.insert(t.sesiones).values(
        d.sesiones.map((s) => ({
          ...s,
          fechaInicio: fecha(s.fechaInicio),
          fechaFin: fecha(s.fechaFin),
        })),
      )
      await tx.insert(t.materiales).values(d.materiales)
      await tx.insert(t.matriculas).values(
        d.matriculas.map((m) => ({
          ...m,
          fechaMatricula: fecha(m.fechaMatricula),
          fechaFinalizacion: fechaONula(m.fechaFinalizacion),
        })),
      )
      await tx
        .insert(t.progresoLecciones)
        .values(d.progreso.map((p) => ({ ...p, fechaCompletado: fechaONula(p.fechaCompletado) })))
      await tx.insert(t.asistencias).values(d.asistencias)
      for (const { preguntas, ...e } of d.evaluaciones) {
        await tx
          .insert(t.evaluaciones)
          .values({ ...e, fechaInicio: fecha(e.fechaInicio), fechaFin: fecha(e.fechaFin) })
        for (const { alternativas, ...p } of preguntas) {
          await tx.insert(t.preguntas).values({ ...p, idEvaluacion: e.idEvaluacion })
          if (alternativas.length) {
            await tx
              .insert(t.alternativas)
              .values(alternativas.map((a) => ({ ...a, idPregunta: p.idPregunta })))
          }
        }
      }
      for (const { respuestas, ...i } of d.intentos) {
        await tx.insert(t.intentos).values({
          ...i,
          fechaInicio: fecha(i.fechaInicio),
          fechaEntrega: fechaONula(i.fechaEntrega),
        })
        for (const { idsAlternativas, ...r } of respuestas) {
          await tx.insert(t.respuestas).values({ ...r, idIntento: i.idIntento })
          if (idsAlternativas.length) {
            await tx.insert(t.respuestaAlternativas).values(
              idsAlternativas.map((idAlternativa) => ({
                idRespuesta: r.idRespuesta,
                idAlternativa,
              })),
            )
          }
        }
      }
      await tx
        .insert(t.certificados)
        .values(d.certificados.map((c) => ({ ...c, fechaEmision: fecha(c.fechaEmision) })))
      await tx.insert(t.planesPago).values(d.planesPago)
      await tx
        .insert(t.cronogramasPago)
        .values(d.cronogramas.map((c) => ({ ...c, fechaCreacion: fecha(c.fechaCreacion) })))
      await tx.insert(t.cuotas).values(d.cuotas)
      await tx.insert(t.pagos).values(
        d.pagos.map((p) => ({
          ...p,
          fechaRegistro: fecha(p.fechaRegistro),
          fechaRevision: fechaONula(p.fechaRevision),
        })),
      )
      await tx.insert(t.anuncios).values(
        d.anuncios.map((a) => ({
          ...a,
          fechaPublicacion: fecha(a.fechaPublicacion),
          fechaExpiracion: fechaONula(a.fechaExpiracion),
        })),
      )
    })
  } finally {
    await pool.end()
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  cargarArchivoEnv()
  if (process.env.NODE_ENV === 'production') throw new Error('La semilla es solo para desarrollo')
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('Falta DATABASE_URL')
  await sembrar(url)
  console.log(`Datos de ejemplo cargados (contraseña de todas las cuentas: ${PASSWORD_DEMO})`)
}
