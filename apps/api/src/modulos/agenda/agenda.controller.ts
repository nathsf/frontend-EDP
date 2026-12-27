import { Controller, Get, Inject, Query } from '@nestjs/common'
import type { EventoAgenda } from '@escuela/shared'
import { and, eq, gte, inArray, isNull, lt, ne } from 'drizzle-orm'
import { Roles, UsuarioActual, type UsuarioToken } from '../../common/decoradores'
import { validacion } from '../../common/errores'
import { iso, isoONulo } from '../../common/fechas'
import { DB, type Db } from '../../database/conexion'
import {
  cursos,
  evaluaciones,
  intentos,
  matriculas,
  respuestas,
  sesiones,
} from '../../database/schema'
import { NucleoService } from '../../nucleo/nucleo.service'

const FECHA = /^\d{4}-\d{2}-\d{2}$/

/**
 * Agenda para el calendario: clases y evaluaciones de los cursos del usuario
 * (matrículas activas del estudiante o cursos asignados al docente) que se cruzan con [desde, hasta].
 */
@Controller()
export class AgendaController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly nucleo: NucleoService,
  ) {}

  @Roles('ESTUDIANTE', 'DOCENTE')
  @Get('mi-agenda')
  async agenda(
    @UsuarioActual() usr: UsuarioToken,
    @Query('desde') desdeTxt = '1970-01-01',
    @Query('hasta') hastaTxt = '9999-12-30',
  ): Promise<EventoAgenda[]> {
    if (!FECHA.test(desdeTxt) || !FECHA.test(hastaTxt)) {
      throw validacion('Usa fechas con el formato AAAA-MM-DD')
    }
    const desde = new Date(`${desdeTxt}T00:00:00Z`)
    const hastaExcl = new Date(new Date(`${hastaTxt}T00:00:00Z`).getTime() + 86_400_000)
    const doc = usr.roles.includes('DOCENTE')
      ? await this.nucleo.docenteDe(usr.idUsuario)
      : undefined
    const est = doc ? undefined : await this.nucleo.estudianteDe(usr.idUsuario)
    const mats = est
      ? await this.db
          .select()
          .from(matriculas)
          .where(
            and(eq(matriculas.idEstudiante, est.idEstudiante), eq(matriculas.estado, 'ACTIVA')),
          )
      : []
    const ids = doc ? await this.nucleo.cursosDelDocente(doc.idDocente) : mats.map((m) => m.idCurso)
    if (!ids.length) return []

    const [clases, evs, cs] = await Promise.all([
      this.db
        .select()
        .from(sesiones)
        .where(
          and(
            inArray(sesiones.idCurso, ids),
            ne(sesiones.estado, 'CANCELADA'),
            lt(sesiones.fechaInicio, hastaExcl),
            gte(sesiones.fechaFin, desde),
          ),
        ),
      this.db
        .select()
        .from(evaluaciones)
        .where(
          and(
            inArray(evaluaciones.idCurso, ids),
            doc ? undefined : ne(evaluaciones.estado, 'BORRADOR'),
            lt(evaluaciones.fechaInicio, hastaExcl),
            gte(evaluaciones.fechaFin, desde),
          ),
        ),
      this.db
        .select({ idCurso: cursos.idCurso, codigo: cursos.codigo, nombre: cursos.nombre })
        .from(cursos)
        .where(inArray(cursos.idCurso, ids)),
    ])
    const idsEv = evs.map((e) => e.idEvaluacion)
    const [usados, pendientes] = await Promise.all([
      !doc && idsEv.length && mats.length
        ? this.db
            .select()
            .from(intentos)
            .where(
              and(
                inArray(intentos.idEvaluacion, idsEv),
                inArray(
                  intentos.idMatricula,
                  mats.map((m) => m.idMatricula),
                ),
                ne(intentos.estado, 'ANULADO'),
              ),
            )
        : [],
      doc && idsEv.length
        ? this.db
            .select({ idEvaluacion: intentos.idEvaluacion })
            .from(respuestas)
            .innerJoin(intentos, eq(intentos.idIntento, respuestas.idIntento))
            .where(
              and(
                inArray(intentos.idEvaluacion, idsEv),
                eq(intentos.estado, 'ENTREGADO'),
                isNull(respuestas.puntaje),
              ),
            )
        : [],
    ])
    const curso = (id: number) => cs.find((c) => c.idCurso === id)!
    const ahora = new Date()
    const eventos: EventoAgenda[] = []
    for (const s of clases) {
      const c = curso(s.idCurso)
      eventos.push({
        tipo: 'CLASE',
        id: s.idSesion,
        idCurso: c.idCurso,
        codigoCurso: c.codigo,
        curso: c.nombre,
        titulo: s.titulo,
        inicio: iso(s.fechaInicio),
        fin: iso(s.fechaFin),
        estado: s.estado,
        enlace: s.enlace,
        urlGrabacion: !doc && !s.grabacionVisible ? null : s.urlGrabacion,
      })
    }
    for (const e of evs) {
      const c = curso(e.idCurso)
      const m = mats.find((x) => x.idCurso === e.idCurso)
      const mios = m
        ? usados.filter((i) => i.idEvaluacion === e.idEvaluacion && i.idMatricula === m.idMatricula)
        : []
      const entregas = mios.flatMap((i) => i.fechaEntrega?.getTime() ?? [])
      const enCurso = mios.some((i) => i.estado === 'EN_CURSO')
      eventos.push({
        tipo: 'EVALUACION',
        id: e.idEvaluacion,
        idCurso: c.idCurso,
        codigoCurso: c.codigo,
        curso: c.nombre,
        titulo: e.titulo,
        inicio: iso(e.fechaInicio),
        fin: iso(e.fechaFin),
        tipoEvaluacion: e.tipo,
        estado: e.estado,
        duracionMinutos: e.duracionMinutos,
        intentosPermitidos: e.intentosPermitidos,
        intentosUsados: m ? mios.length : null,
        fechaEntrega: isoONulo(entregas.length ? new Date(Math.max(...entregas)) : null),
        disponible:
          !!m &&
          e.estado === 'PUBLICADA' &&
          ahora >= e.fechaInicio &&
          ahora <= e.fechaFin &&
          (enCurso || mios.length < e.intentosPermitidos),
        porCalificar: doc
          ? pendientes.filter((p) => p.idEvaluacion === e.idEvaluacion).length
          : null,
      })
    }
    return eventos.sort((a, b) => a.inicio.localeCompare(b.inicio))
  }
}
