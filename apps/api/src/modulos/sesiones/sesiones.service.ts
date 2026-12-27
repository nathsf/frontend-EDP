import { Inject, Injectable } from '@nestjs/common'
import {
  puedePasarLista,
  resumirAsistencia,
  type Asistencia,
  type AsistenciaSesion,
  type EstadoAsistencia,
  type EstadoSesion,
  type FiltroAsistencias,
  type GrabacionFormInput,
  type RegistroAsistencia,
  type Sesion,
  type SesionFormInput,
} from '@escuela/shared'
import { and, asc, count, desc, eq, gte, inArray, isNull, ne } from 'drizzle-orm'
import type { UsuarioToken } from '../../common/decoradores'
import { ErrorApi, noEncontrado, reglaNegocio } from '../../common/errores'
import { aFecha, iso } from '../../common/fechas'
import { DB, type Db } from '../../database/conexion'
import {
  asistencias,
  cursos,
  docentes,
  matriculas,
  sesiones,
  usuarios,
} from '../../database/schema'
import { nombreCompleto, NucleoService } from '../../nucleo/nucleo.service'

type SesionFila = typeof sesiones.$inferSelect

@Injectable()
export class SesionesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly nucleo: NucleoService,
  ) {}

  /** Al alumno no se le muestra la grabación hasta que el docente la marca visible. */
  async aSesiones(filas: SesionFila[], ocultarGrabacion: boolean): Promise<Sesion[]> {
    if (!filas.length) return []
    const nombres = await this.db
      .select({ id: docentes.idDocente, nombres: usuarios.nombres, apellidos: usuarios.apellidos })
      .from(docentes)
      .innerJoin(usuarios, eq(usuarios.idUsuario, docentes.idUsuario))
      .where(
        inArray(
          docentes.idDocente,
          filas.map((s) => s.idDocente),
        ),
      )
    return filas.map(({ idDocente, ...s }) => {
      const d = nombres.find((n) => n.id === idDocente)
      return {
        ...s,
        docente: d ? nombreCompleto(d) : '—',
        fechaInicio: iso(s.fechaInicio),
        fechaFin: iso(s.fechaFin),
        urlGrabacion: ocultarGrabacion && !s.grabacionVisible ? null : s.urlGrabacion,
      }
    })
  }

  private async sesion(idSesion: number) {
    const [s] = await this.db.select().from(sesiones).where(eq(sesiones.idSesion, idSesion))
    if (!s) throw noEncontrado('Sesión no encontrada')
    return s
  }

  async delCurso(usr: UsuarioToken, idCurso: number) {
    await this.nucleo.exigirAccesoCurso(usr, idCurso)
    const filas = await this.db
      .select()
      .from(sesiones)
      .where(eq(sesiones.idCurso, idCurso))
      .orderBy(asc(sesiones.fechaInicio))
    return this.aSesiones(filas, !this.nucleo.esPersonal(usr))
  }

  /** Próximas clases de los cursos del usuario (matrículas activas o cursos que dicta). */
  async mias(usr: UsuarioToken) {
    const ids: number[] = []
    const est = await this.nucleo.estudianteDe(usr.idUsuario)
    if (est) {
      const mats = await this.nucleo.matriculasConAcceso(est.idEstudiante)
      ids.push(...mats.map((m) => m.idCurso))
    }
    const doc = await this.nucleo.docenteDe(usr.idUsuario)
    if (doc) ids.push(...(await this.nucleo.cursosDelDocente(doc.idDocente)))
    if (!ids.length) return []
    const filas = await this.db
      .select({ s: sesiones, curso: cursos.nombre })
      .from(sesiones)
      .innerJoin(cursos, eq(cursos.idCurso, sesiones.idCurso))
      .where(
        and(
          inArray(sesiones.idCurso, ids),
          ne(sesiones.estado, 'CANCELADA'),
          gte(sesiones.fechaFin, new Date()),
        ),
      )
      .orderBy(asc(sesiones.fechaInicio))
    const dto = await this.aSesiones(
      filas.map((f) => f.s),
      !doc,
    )
    return dto.map((s, i) => ({ ...s, curso: filas[i]!.curso }))
  }

  async crear(usr: UsuarioToken, idCurso: number, d: SesionFormInput) {
    await this.nucleo.cursoPorId(idCurso)
    const { idDocente } = await this.nucleo.exigirDocenteDelCurso(usr.idUsuario, idCurso)
    const fechaInicio = aFecha(d.fechaInicio)
    const fechaFin = aFecha(d.fechaFin)
    if (fechaFin <= fechaInicio) {
      throw new ErrorApi(422, 'RESTRICCION', 'La sesión termina antes de empezar')
    }
    const [nueva] = await this.db
      .insert(sesiones)
      .values({
        idCurso,
        idDocente,
        titulo: d.titulo,
        plataforma: d.plataforma,
        enlace: d.enlace,
        fechaInicio,
        fechaFin,
      })
      .$returningId()
    const [dto] = await this.aSesiones([await this.sesion(nueva!.idSesion)], false)
    return dto
  }

  async cambiarEstado(usr: UsuarioToken, idSesion: number, estado: EstadoSesion) {
    const s = await this.sesion(idSesion)
    await this.nucleo.exigirDocenteDelCurso(usr.idUsuario, s.idCurso)
    await this.db.transaction(async (tx) => {
      await tx.update(sesiones).set({ estado }).where(eq(sesiones.idSesion, idSesion))
      if (estado === 'FINALIZADA') {
        // Quien no tiene asistencia registrada queda AUSENTE.
        const activas = await tx
          .select({ id: matriculas.idMatricula })
          .from(matriculas)
          .where(and(eq(matriculas.idCurso, s.idCurso), eq(matriculas.estado, 'ACTIVA')))
        if (activas.length) {
          await tx
            .insert(asistencias)
            .ignore()
            .values(
              activas.map((m) => ({ idSesion, idMatricula: m.id, estado: 'AUSENTE' as const })),
            )
        }
      }
    })
    const [dto] = await this.aSesiones([await this.sesion(idSesion)], false)
    return dto
  }

  async grabacion(usr: UsuarioToken, idSesion: number, d: GrabacionFormInput) {
    const s = await this.sesion(idSesion)
    await this.nucleo.exigirDocenteDelCurso(usr.idUsuario, s.idCurso)
    if (d.grabacionVisible && !d.urlGrabacion) {
      throw new ErrorApi(422, 'RESTRICCION', 'No se puede marcar visible una grabación sin URL')
    }
    await this.db
      .update(sesiones)
      .set({ urlGrabacion: d.urlGrabacion || null, grabacionVisible: d.grabacionVisible })
      .where(eq(sesiones.idSesion, idSesion))
    const [dto] = await this.aSesiones([await this.sesion(idSesion)], false)
    return dto
  }

  async asistenciasDe(usr: UsuarioToken, idSesion: number): Promise<Asistencia[]> {
    const s = await this.sesion(idSesion)
    if (!usr.roles.includes('ADMIN')) {
      await this.nucleo.exigirDocenteDelCurso(usr.idUsuario, s.idCurso)
    }
    const [mats, registradas] = await Promise.all([
      this.db
        .select()
        .from(matriculas)
        .where(eq(matriculas.idCurso, s.idCurso))
        .orderBy(matriculas.idMatricula),
      this.db.select().from(asistencias).where(eq(asistencias.idSesion, idSesion)),
    ])
    const visibles = mats.filter(
      (m) => m.estado === 'ACTIVA' || registradas.some((a) => a.idMatricula === m.idMatricula),
    )
    const nombres = await this.nucleo.nombresEstudiantes(visibles.map((m) => m.idEstudiante))
    return visibles.map((m) => ({
      idMatricula: m.idMatricula,
      estudiante: nombres.get(m.idEstudiante) ?? '—',
      estado: registradas.find((a) => a.idMatricula === m.idMatricula)?.estado ?? null,
    }))
  }

  async registrarAsistencias(
    usr: UsuarioToken,
    idSesion: number,
    lista: { idMatricula: number; estado: EstadoAsistencia }[],
  ) {
    const s = await this.sesion(idSesion)
    await this.nucleo.exigirDocenteDelCurso(usr.idUsuario, s.idCurso)
    if (!puedePasarLista(s)) {
      throw reglaNegocio(
        s.estado === 'CANCELADA'
          ? 'La clase fue cancelada: no lleva asistencia'
          : 'Podrás pasar lista cuando empiece la clase',
      )
    }
    if (!lista.length) return { ok: true }
    const mats = await this.db
      .select({
        id: matriculas.idMatricula,
        idCurso: matriculas.idCurso,
        estado: matriculas.estado,
      })
      .from(matriculas)
      .where(
        inArray(
          matriculas.idMatricula,
          lista.map((a) => a.idMatricula),
        ),
      )
    if (lista.some((a) => mats.find((m) => m.id === a.idMatricula)?.idCurso !== s.idCurso)) {
      throw new ErrorApi(422, 'REFERENCIA_INVALIDA', 'Matrícula de otro curso')
    }
    // Una matrícula que ya no está activa solo se corrige si tenía asistencia en esta clase.
    const inactivas = mats.filter((m) => m.estado !== 'ACTIVA').map((m) => m.id)
    if (inactivas.length) {
      const previas = await this.db
        .select({ id: asistencias.idMatricula })
        .from(asistencias)
        .where(and(eq(asistencias.idSesion, idSesion), inArray(asistencias.idMatricula, inactivas)))
      if (previas.length < inactivas.length) {
        throw reglaNegocio('Hay estudiantes sin matrícula activa. Actualiza la lista.')
      }
    }
    await this.db.transaction(async (tx) => {
      for (const a of lista) {
        await tx
          .insert(asistencias)
          .values({ idSesion, idMatricula: a.idMatricula, estado: a.estado })
          .onDuplicateKeyUpdate({ set: { estado: a.estado } })
      }
    })
    return { ok: true }
  }

  /** Clases ya empezadas del curso por estudiante, para el registro del docente. */
  async registroDelCurso(usr: UsuarioToken, idCurso: number): Promise<RegistroAsistencia> {
    await this.nucleo.cursoPorId(idCurso)
    await this.nucleo.exigirDocenteDelCurso(usr.idUsuario, idCurso)
    const [filas, mats, marcas] = await Promise.all([
      this.db
        .select()
        .from(sesiones)
        .where(eq(sesiones.idCurso, idCurso))
        .orderBy(asc(sesiones.fechaInicio), asc(sesiones.idSesion)),
      this.db.select().from(matriculas).where(eq(matriculas.idCurso, idCurso)),
      this.db
        .select({
          idSesion: asistencias.idSesion,
          idMatricula: asistencias.idMatricula,
          estado: asistencias.estado,
        })
        .from(asistencias)
        .innerJoin(sesiones, eq(sesiones.idSesion, asistencias.idSesion))
        .where(eq(sesiones.idCurso, idCurso)),
    ])
    const ahora = new Date()
    const dictadas = filas.filter((s) => puedePasarLista(s, ahora))
    const idsDictadas = new Set(dictadas.map((s) => s.idSesion))
    const validas = marcas.filter((a) => idsDictadas.has(a.idSesion))
    const activas = mats.filter((m) => m.estado === 'ACTIVA')
    const visibles = mats.filter(
      (m) => m.estado === 'ACTIVA' || validas.some((a) => a.idMatricula === m.idMatricula),
    )
    const nombres = await this.nucleo.nombresEstudiantes(visibles.map((m) => m.idEstudiante))
    return {
      sesiones: dictadas.map((s) => {
        const marcados = new Set(
          validas.filter((a) => a.idSesion === s.idSesion).map((a) => a.idMatricula),
        )
        return {
          idSesion: s.idSesion,
          titulo: s.titulo,
          fechaInicio: iso(s.fechaInicio),
          fechaFin: iso(s.fechaFin),
          estado: s.estado,
          sinMarcar:
            s.estado === 'FINALIZADA'
              ? 0
              : activas.filter((m) => !marcados.has(m.idMatricula)).length,
        }
      }),
      estudiantes: visibles
        .map((m) => ({
          idMatricula: m.idMatricula,
          estudiante: nombres.get(m.idEstudiante) ?? '—',
          estadoMatricula: m.estado,
          marcas: validas
            .filter((a) => a.idMatricula === m.idMatricula)
            .map(({ idSesion, estado }) => ({ idSesion, estado })),
        }))
        .sort((a, b) => a.estudiante.localeCompare(b.estudiante, 'es')),
    }
  }

  /** Clases ya empezadas de toda la escuela, de la más reciente a la más antigua. */
  async asistenciasPorSesion(filtro: FiltroAsistencias): Promise<AsistenciaSesion[]> {
    const filas = await this.db
      .select({
        s: sesiones,
        codigoCurso: cursos.codigo,
        curso: cursos.nombre,
        nombres: usuarios.nombres,
        apellidos: usuarios.apellidos,
      })
      .from(sesiones)
      .innerJoin(cursos, eq(cursos.idCurso, sesiones.idCurso))
      .innerJoin(docentes, eq(docentes.idDocente, sesiones.idDocente))
      .innerJoin(usuarios, eq(usuarios.idUsuario, docentes.idUsuario))
      .where(
        and(
          filtro.idCurso ? eq(sesiones.idCurso, filtro.idCurso) : undefined,
          filtro.idDocente ? eq(sesiones.idDocente, filtro.idDocente) : undefined,
        ),
      )
      .orderBy(desc(sesiones.fechaInicio), desc(sesiones.idSesion))
    const ahora = new Date()
    const dictadas = filas.filter(({ s }) => puedePasarLista(s, ahora))
    if (!dictadas.length) return []
    const ids = dictadas.map(({ s }) => s.idSesion)
    const [marcas, faltantes] = await Promise.all([
      this.db
        .select({ idSesion: asistencias.idSesion, estado: asistencias.estado })
        .from(asistencias)
        .where(inArray(asistencias.idSesion, ids)),
      this.db
        .select({ idSesion: sesiones.idSesion, n: count() })
        .from(sesiones)
        .innerJoin(
          matriculas,
          and(eq(matriculas.idCurso, sesiones.idCurso), eq(matriculas.estado, 'ACTIVA')),
        )
        .leftJoin(
          asistencias,
          and(
            eq(asistencias.idSesion, sesiones.idSesion),
            eq(asistencias.idMatricula, matriculas.idMatricula),
          ),
        )
        .where(
          and(
            inArray(sesiones.idSesion, ids),
            ne(sesiones.estado, 'FINALIZADA'),
            isNull(asistencias.idMatricula),
          ),
        )
        .groupBy(sesiones.idSesion),
    ])
    const porSesion = new Map<number, EstadoAsistencia[]>()
    for (const m of marcas) {
      porSesion.set(m.idSesion, [...(porSesion.get(m.idSesion) ?? []), m.estado])
    }
    return dictadas.map(({ s, codigoCurso, curso, ...d }) => ({
      idSesion: s.idSesion,
      titulo: s.titulo,
      fechaInicio: iso(s.fechaInicio),
      fechaFin: iso(s.fechaFin),
      estado: s.estado,
      idCurso: s.idCurso,
      codigoCurso,
      curso,
      idDocente: s.idDocente,
      docente: nombreCompleto(d),
      resumen: resumirAsistencia(porSesion.get(s.idSesion) ?? []),
      sinMarcar: faltantes.find((f) => f.idSesion === s.idSesion)?.n ?? 0,
    }))
  }

  async misAsistencias(usr: UsuarioToken, idCurso: number) {
    const m = await this.nucleo.matriculaDe(usr.idUsuario, idCurso)
    return this.db.select().from(asistencias).where(eq(asistencias.idMatricula, m.idMatricula))
  }
}
