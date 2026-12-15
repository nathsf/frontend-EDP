import { Inject, Injectable } from '@nestjs/common'
import {
  type Evaluacion,
  type EvaluacionFormInput,
  type Intento,
  type PreguntaFormInput,
  type RespuestaInput,
  type RespuestaPorCalificar,
  validarPuntajes,
} from '@escuela/shared'
import { and, asc, eq, inArray, isNull, max, ne, type SQL } from 'drizzle-orm'
import type { UsuarioToken } from '../../common/decoradores'
import { ErrorApi, noEncontrado, reglaNegocio, validacion } from '../../common/errores'
import { aFecha, iso, isoONulo } from '../../common/fechas'
import { DB, type Db, type DbOTx, type Tx } from '../../database/conexion'
import {
  alternativas,
  cursos,
  evaluaciones,
  intentos,
  matriculas,
  preguntas,
  respuestaAlternativas,
  respuestas,
} from '../../database/schema'
import { NucleoService } from '../../nucleo/nucleo.service'

type EvaluacionFila = typeof evaluaciones.$inferSelect
type IntentoFila = typeof intentos.$inferSelect
type EvaluacionCompleta = Omit<Evaluacion, 'fechaInicio' | 'fechaFin'> & {
  fechaInicio: Date
  fechaFin: Date
  preguntas: (Evaluacion['preguntas'][number] & {
    alternativas: { idAlternativa: number; texto: string; esCorrecta: boolean; orden: number }[]
  })[]
}

/** Margen para la latencia de red al guardar la última respuesta. */
const GRACIA_MS = 60_000

@Injectable()
export class EvaluacionesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly nucleo: NucleoService,
  ) {}

  // ---------- Lectura ----------

  async cargar(filtro: SQL, db: DbOTx = this.db): Promise<EvaluacionCompleta[]> {
    const evs = await db
      .select()
      .from(evaluaciones)
      .where(filtro)
      .orderBy(evaluaciones.idEvaluacion)
    if (!evs.length) return []
    const ps = await db
      .select()
      .from(preguntas)
      .where(
        inArray(
          preguntas.idEvaluacion,
          evs.map((e) => e.idEvaluacion),
        ),
      )
      .orderBy(asc(preguntas.orden), asc(preguntas.idPregunta))
    const alts = ps.length
      ? await db
          .select()
          .from(alternativas)
          .where(
            inArray(
              alternativas.idPregunta,
              ps.map((p) => p.idPregunta),
            ),
          )
          .orderBy(asc(alternativas.orden), asc(alternativas.idAlternativa))
      : []
    return evs.map((e) => ({
      ...e,
      preguntas: ps
        .filter((p) => p.idEvaluacion === e.idEvaluacion)
        .map(({ idEvaluacion: _e, ...p }) => ({
          ...p,
          alternativas: alts
            .filter((a) => a.idPregunta === p.idPregunta)
            .map(({ idPregunta: _p, ...a }) => a),
        })),
    }))
  }

  async completa(idEvaluacion: number, db: DbOTx = this.db) {
    const [e] = await this.cargar(eq(evaluaciones.idEvaluacion, idEvaluacion), db)
    if (!e) throw noEncontrado('Evaluación no encontrada')
    return e
  }

  /** Nunca se envía es_correcta al alumno. */
  aDto(e: EvaluacionCompleta, sinRespuestas: boolean): Evaluacion {
    return {
      ...e,
      fechaInicio: iso(e.fechaInicio),
      fechaFin: iso(e.fechaFin),
      preguntas: e.preguntas.map((p) => ({
        ...p,
        alternativas: p.alternativas.map((a) =>
          sinRespuestas ? { idAlternativa: a.idAlternativa, texto: a.texto, orden: a.orden } : a,
        ),
      })),
    }
  }

  async delCurso(usr: UsuarioToken, idCurso: number) {
    await this.nucleo.exigirAccesoCurso(usr, idCurso)
    const alumno = !this.nucleo.esPersonal(usr)
    const evs = await this.cargar(
      and(
        eq(evaluaciones.idCurso, idCurso),
        alumno ? ne(evaluaciones.estado, 'BORRADOR') : undefined,
      )!,
    )
    return evs.map((e) => this.aDto(e, alumno))
  }

  async una(usr: UsuarioToken, idEvaluacion: number) {
    const e = await this.completa(idEvaluacion)
    await this.nucleo.exigirAccesoCurso(usr, e.idCurso)
    const alumno = !this.nucleo.esPersonal(usr)
    if (alumno && e.estado === 'BORRADOR') throw noEncontrado('Evaluación no encontrada')
    return this.aDto(e, alumno)
  }

  // ---------- Construcción (docente) ----------

  private async editable(usr: UsuarioToken, idEvaluacion: number, exigirBorrador = true) {
    const [e] = await this.db
      .select()
      .from(evaluaciones)
      .where(eq(evaluaciones.idEvaluacion, idEvaluacion))
    if (!e) throw noEncontrado('Evaluación no encontrada')
    await this.nucleo.exigirDocenteDelCurso(usr.idUsuario, e.idCurso)
    if (exigirBorrador && e.estado !== 'BORRADOR') {
      throw reglaNegocio('Solo se editan evaluaciones en borrador')
    }
    return e
  }

  async crear(usr: UsuarioToken, idCurso: number, d: EvaluacionFormInput) {
    await this.nucleo.cursoPorId(idCurso)
    await this.nucleo.exigirDocenteDelCurso(usr.idUsuario, idCurso)
    const fechaInicio = aFecha(d.fechaInicio)
    const fechaFin = aFecha(d.fechaFin)
    if (fechaFin <= fechaInicio) throw validacion('El fin debe ser posterior al inicio')
    const [nueva] = await this.db
      .insert(evaluaciones)
      .values({
        idCurso,
        titulo: d.titulo,
        descripcion: d.descripcion || null,
        tipo: d.tipo,
        fechaInicio,
        fechaFin,
        duracionMinutos: d.duracionMinutos ?? null,
        puntajeMaximo: d.puntajeMaximo,
        notaMinima: d.notaMinima,
        intentosPermitidos: d.intentosPermitidos,
      })
      .$returningId()
    return this.aDto(await this.completa(nueva!.idEvaluacion), false)
  }

  private async insertarAlternativas(tx: Tx, idPregunta: number, d: PreguntaFormInput) {
    if (d.tipo === 'ABIERTA' || !d.alternativas.length) return
    await tx.insert(alternativas).values(
      d.alternativas.map((a, i) => ({
        idPregunta,
        texto: a.texto,
        esCorrecta: a.esCorrecta,
        orden: i + 1,
      })),
    )
  }

  async agregarPregunta(usr: UsuarioToken, idEvaluacion: number, d: PreguntaFormInput) {
    await this.editable(usr, idEvaluacion)
    await this.db.transaction(async (tx) => {
      const [r] = await tx
        .select({ n: max(preguntas.orden) })
        .from(preguntas)
        .where(eq(preguntas.idEvaluacion, idEvaluacion))
      const [nueva] = await tx
        .insert(preguntas)
        .values({
          idEvaluacion,
          enunciado: d.enunciado,
          tipo: d.tipo,
          puntaje: d.puntaje,
          orden: (r?.n ?? 0) + 1,
        })
        .$returningId()
      await this.insertarAlternativas(tx, nueva!.idPregunta, d)
    })
    return this.aDto(await this.completa(idEvaluacion), false)
  }

  private async preguntaPorId(idPregunta: number) {
    const [p] = await this.db.select().from(preguntas).where(eq(preguntas.idPregunta, idPregunta))
    if (!p) throw noEncontrado('Pregunta no encontrada')
    return p
  }

  async editarPregunta(usr: UsuarioToken, idPregunta: number, d: PreguntaFormInput) {
    const p = await this.preguntaPorId(idPregunta)
    await this.editable(usr, p.idEvaluacion)
    await this.db.transaction(async (tx) => {
      await tx
        .update(preguntas)
        .set({ enunciado: d.enunciado, tipo: d.tipo, puntaje: d.puntaje })
        .where(eq(preguntas.idPregunta, idPregunta))
      await tx.delete(alternativas).where(eq(alternativas.idPregunta, idPregunta))
      await this.insertarAlternativas(tx, idPregunta, d)
    })
    return this.aDto(await this.completa(p.idEvaluacion), false)
  }

  async eliminarPregunta(usr: UsuarioToken, idPregunta: number) {
    const p = await this.preguntaPorId(idPregunta)
    await this.editable(usr, p.idEvaluacion)
    await this.db.transaction(async (tx) => {
      await tx.delete(preguntas).where(eq(preguntas.idPregunta, idPregunta))
      const resto = await tx
        .select({ id: preguntas.idPregunta })
        .from(preguntas)
        .where(eq(preguntas.idEvaluacion, p.idEvaluacion))
        .orderBy(asc(preguntas.orden))
      for (const [i, x] of resto.entries()) {
        await tx
          .update(preguntas)
          .set({ orden: i + 1 })
          .where(eq(preguntas.idPregunta, x.id))
      }
    })
    return this.aDto(await this.completa(p.idEvaluacion), false)
  }

  /** Regla [App]: la suma de puntajes debe ser igual al puntaje máximo. */
  async publicar(usr: UsuarioToken, idEvaluacion: number) {
    await this.editable(usr, idEvaluacion)
    const e = await this.completa(idEvaluacion)
    const error = validarPuntajes(e)
    if (error) throw reglaNegocio(error)
    await this.db
      .update(evaluaciones)
      .set({ estado: 'PUBLICADA' })
      .where(eq(evaluaciones.idEvaluacion, idEvaluacion))
    return this.aDto(await this.completa(idEvaluacion), false)
  }

  async cerrar(usr: UsuarioToken, idEvaluacion: number) {
    await this.editable(usr, idEvaluacion, false)
    await this.db
      .update(evaluaciones)
      .set({ estado: 'CERRADA' })
      .where(eq(evaluaciones.idEvaluacion, idEvaluacion))
    return this.aDto(await this.completa(idEvaluacion), false)
  }

  // ---------- Intentos (estudiante) ----------

  private async aIntentos(filas: IntentoFila[]): Promise<Intento[]> {
    if (!filas.length) return []
    const mats = await this.db
      .select({ id: matriculas.idMatricula, idEstudiante: matriculas.idEstudiante })
      .from(matriculas)
      .where(
        inArray(
          matriculas.idMatricula,
          filas.map((i) => i.idMatricula),
        ),
      )
    const nombres = await this.nucleo.nombresEstudiantes(mats.map((m) => m.idEstudiante))
    return filas.map((i) => ({
      idIntento: i.idIntento,
      idEvaluacion: i.idEvaluacion,
      idMatricula: i.idMatricula,
      estudiante: nombres.get(mats.find((m) => m.id === i.idMatricula)?.idEstudiante ?? 0) ?? '—',
      numeroIntento: i.numeroIntento,
      fechaInicio: iso(i.fechaInicio),
      fechaEntrega: isoONulo(i.fechaEntrega),
      puntajeObtenido: i.puntajeObtenido,
      estado: i.estado,
    }))
  }

  private async intento(idIntento: number, db: DbOTx = this.db) {
    const [i] = await db.select().from(intentos).where(eq(intentos.idIntento, idIntento))
    if (!i) throw noEncontrado('Intento no encontrado')
    return i
  }

  async misIntentosDe(usr: UsuarioToken, idEvaluacion: number) {
    const [e] = await this.db
      .select()
      .from(evaluaciones)
      .where(eq(evaluaciones.idEvaluacion, idEvaluacion))
    if (!e) throw noEncontrado('Evaluación no encontrada')
    const m = await this.nucleo.matriculaDe(usr.idUsuario, e.idCurso)
    const filas = await this.db
      .select()
      .from(intentos)
      .where(and(eq(intentos.idEvaluacion, idEvaluacion), eq(intentos.idMatricula, m.idMatricula)))
      .orderBy(intentos.numeroIntento)
    return this.aIntentos(filas)
  }

  async misIntentos(usr: UsuarioToken) {
    const est = await this.nucleo.estudianteDe(usr.idUsuario)
    if (!est) return []
    const filas = await this.db
      .select({ i: intentos, e: evaluaciones, curso: cursos.nombre })
      .from(intentos)
      .innerJoin(matriculas, eq(matriculas.idMatricula, intentos.idMatricula))
      .innerJoin(evaluaciones, eq(evaluaciones.idEvaluacion, intentos.idEvaluacion))
      .innerJoin(cursos, eq(cursos.idCurso, evaluaciones.idCurso))
      .where(eq(matriculas.idEstudiante, est.idEstudiante))
      .orderBy(intentos.idIntento)
    const dto = await this.aIntentos(filas.map((f) => f.i))
    return dto.map((i, k) => ({
      ...i,
      evaluacion: filas[k]!.e.titulo,
      curso: filas[k]!.curso,
      puntajeMaximo: filas[k]!.e.puntajeMaximo,
      notaMinima: filas[k]!.e.notaMinima,
    }))
  }

  /** Momento en que el intento deja de aceptar respuestas. */
  private limite(i: IntentoFila, e: Pick<EvaluacionFila, 'duracionMinutos' | 'fechaFin'>) {
    const porDuracion = e.duracionMinutos
      ? i.fechaInicio.getTime() + e.duracionMinutos * 60_000
      : Infinity
    return Math.min(porDuracion, e.fechaFin.getTime()) + GRACIA_MS
  }

  /** sp_registrar_intento: valida matrícula, estado, horario e intentos disponibles. */
  async iniciar(usr: UsuarioToken, idEvaluacion: number) {
    const [e] = await this.db
      .select()
      .from(evaluaciones)
      .where(eq(evaluaciones.idEvaluacion, idEvaluacion))
    if (!e) throw noEncontrado('Evaluación no encontrada')
    const m = await this.nucleo.matriculaDe(usr.idUsuario, e.idCurso)
    if (m.estado !== 'ACTIVA') throw reglaNegocio('La matrícula no está activa')
    if (e.estado !== 'PUBLICADA') throw reglaNegocio('La evaluación no está publicada')
    const ahora = new Date()
    if (ahora < e.fechaInicio || ahora > e.fechaFin) {
      throw reglaNegocio('La evaluación está fuera de horario')
    }
    const id = await this.db.transaction(async (tx) => {
      // Bloquea la matrícula para que dos pestañas no abran dos intentos a la vez.
      await tx
        .select({ id: matriculas.idMatricula })
        .from(matriculas)
        .where(eq(matriculas.idMatricula, m.idMatricula))
        .for('update')
      const previos = await tx
        .select()
        .from(intentos)
        .where(
          and(eq(intentos.idEvaluacion, idEvaluacion), eq(intentos.idMatricula, m.idMatricula)),
        )
      const enCurso = previos.find((i) => i.estado === 'EN_CURSO')
      if (enCurso) {
        if (Date.now() <= this.limite(enCurso, e)) return enCurso.idIntento
        // Se le acabó el tiempo sin entregar: se entrega como está.
        await this.entregarEn(tx, enCurso)
      }
      if (previos.filter((i) => i.estado !== 'ANULADO').length >= e.intentosPermitidos) {
        throw new ErrorApi(409, 'INTENTOS_AGOTADOS', 'Ya usaste todos tus intentos')
      }
      const [nuevo] = await tx
        .insert(intentos)
        .values({
          idEvaluacion,
          idMatricula: m.idMatricula,
          numeroIntento: previos.length + 1,
          fechaInicio: ahora,
        })
        .$returningId()
      return nuevo!.idIntento
    })
    const [dto] = await this.aIntentos([await this.intento(id)])
    return dto
  }

  private async intentoPropio(usr: UsuarioToken, idIntento: number) {
    const [fila] = await this.db
      .select({ i: intentos, idEstudiante: matriculas.idEstudiante })
      .from(intentos)
      .innerJoin(matriculas, eq(matriculas.idMatricula, intentos.idMatricula))
      .where(eq(intentos.idIntento, idIntento))
    const est = await this.nucleo.estudianteDe(usr.idUsuario)
    if (!fila || fila.idEstudiante !== est?.idEstudiante)
      throw noEncontrado('Intento no encontrado')
    return fila.i
  }

  async respuestasDe(usr: UsuarioToken, idIntento: number) {
    const i = await this.intentoPropio(usr, idIntento)
    const rs = await this.db.select().from(respuestas).where(eq(respuestas.idIntento, i.idIntento))
    const alts = rs.length
      ? await this.db
          .select()
          .from(respuestaAlternativas)
          .where(
            inArray(
              respuestaAlternativas.idRespuesta,
              rs.map((r) => r.idRespuesta),
            ),
          )
      : []
    return rs.map((r) => ({
      idPregunta: r.idPregunta,
      idsAlternativas: alts
        .filter((a) => a.idRespuesta === r.idRespuesta)
        .map((a) => a.idAlternativa),
      textoRespuesta: r.textoRespuesta,
    }))
  }

  async guardarRespuesta(
    usr: UsuarioToken,
    idIntento: number,
    idPregunta: number,
    d: RespuestaInput,
  ) {
    const i = await this.intentoPropio(usr, idIntento)
    if (i.estado !== 'EN_CURSO') throw reglaNegocio('El intento ya fue entregado')
    const e = await this.completa(i.idEvaluacion)
    if (Date.now() > this.limite(i, e)) {
      throw reglaNegocio('Se acabó el tiempo de la evaluación')
    }
    const p = e.preguntas.find((x) => x.idPregunta === idPregunta)
    if (!p) throw new ErrorApi(422, 'REFERENCIA_INVALIDA', 'La pregunta no es de esta evaluación')
    const ids = [...new Set(d.idsAlternativas ?? [])]
    if (p.tipo === 'ABIERTA' && ids.length) throw validacion('Esta pregunta es abierta')
    if (p.tipo === 'OPCION_UNICA' && ids.length > 1) throw validacion('Marca una sola alternativa')
    if (ids.some((id) => !p.alternativas.some((a) => a.idAlternativa === id))) {
      throw new ErrorApi(422, 'REFERENCIA_INVALIDA', 'Alternativa no válida')
    }
    const texto = p.tipo === 'ABIERTA' ? (d.textoRespuesta ?? null) : null
    await this.db.transaction(async (tx) => {
      await tx
        .insert(respuestas)
        .values({ idIntento, idPregunta, textoRespuesta: texto })
        .onDuplicateKeyUpdate({ set: { textoRespuesta: texto } })
      const [r] = await tx
        .select({ id: respuestas.idRespuesta })
        .from(respuestas)
        .where(and(eq(respuestas.idIntento, idIntento), eq(respuestas.idPregunta, idPregunta)))
      await tx.delete(respuestaAlternativas).where(eq(respuestaAlternativas.idRespuesta, r!.id))
      if (ids.length) {
        await tx
          .insert(respuestaAlternativas)
          .values(ids.map((idAlternativa) => ({ idRespuesta: r!.id, idAlternativa })))
      }
    })
    return { ok: true }
  }

  async entregar(usr: UsuarioToken, idIntento: number) {
    const i = await this.intentoPropio(usr, idIntento)
    await this.db.transaction(async (tx) => {
      const [bloq] = await tx
        .select()
        .from(intentos)
        .where(eq(intentos.idIntento, i.idIntento))
        .for('update')
      if (bloq!.estado !== 'EN_CURSO') throw reglaNegocio('El intento ya fue entregado')
      await this.entregarEn(tx, bloq!)
    })
    const [dto] = await this.aIntentos([await this.intento(idIntento)])
    return dto
  }

  /** Marca ENTREGADO y califica las preguntas cerradas; las abiertas esperan al docente. */
  private async entregarEn(tx: Tx, i: IntentoFila) {
    const e = await this.completa(i.idEvaluacion, tx)
    await tx
      .update(intentos)
      .set({ estado: 'ENTREGADO', fechaEntrega: new Date() })
      .where(eq(intentos.idIntento, i.idIntento))
    const rs = await tx.select().from(respuestas).where(eq(respuestas.idIntento, i.idIntento))
    const marcadas = rs.length
      ? await tx
          .select()
          .from(respuestaAlternativas)
          .where(
            inArray(
              respuestaAlternativas.idRespuesta,
              rs.map((r) => r.idRespuesta),
            ),
          )
      : []
    for (const p of e.preguntas) {
      let r = rs.find((x) => x.idPregunta === p.idPregunta)
      if (!r) {
        const [nueva] = await tx
          .insert(respuestas)
          .values({ idIntento: i.idIntento, idPregunta: p.idPregunta })
          .$returningId()
        r = {
          idRespuesta: nueva!.idRespuesta,
          idIntento: i.idIntento,
          idPregunta: p.idPregunta,
          textoRespuesta: null,
          puntaje: null,
          observacion: null,
        }
      }
      let puntaje: number | null
      if (p.tipo === 'ABIERTA') {
        puntaje = r.textoRespuesta?.trim() ? null : 0
      } else {
        const correctas = p.alternativas
          .filter((a) => a.esCorrecta)
          .map((a) => a.idAlternativa)
          .sort((a, b) => a - b)
        const elegidas = marcadas
          .filter((m) => m.idRespuesta === r!.idRespuesta)
          .map((m) => m.idAlternativa)
          .sort((a, b) => a - b)
        const igual =
          correctas.length === elegidas.length && correctas.every((c, k) => c === elegidas[k])
        puntaje = igual ? p.puntaje : 0
      }
      await tx.update(respuestas).set({ puntaje }).where(eq(respuestas.idRespuesta, r.idRespuesta))
    }
    await this.recalcular(tx, i.idIntento)
  }

  /** Si todas las respuestas tienen puntaje, el intento queda CALIFICADO con la suma. */
  private async recalcular(tx: Tx, idIntento: number, calificadoPor?: number) {
    const rs = await tx
      .select({ puntaje: respuestas.puntaje })
      .from(respuestas)
      .where(eq(respuestas.idIntento, idIntento))
    if (rs.some((r) => r.puntaje === null)) return
    const total = Math.round(rs.reduce((s, r) => s + (r.puntaje ?? 0), 0) * 100) / 100
    await tx
      .update(intentos)
      .set({
        puntajeObtenido: total,
        estado: 'CALIFICADO',
        ...(calificadoPor ? { calificadoPor, fechaCalificacion: new Date() } : {}),
      })
      .where(eq(intentos.idIntento, idIntento))
  }

  // ---------- Calificación (docente) ----------

  async porCalificar(usr: UsuarioToken): Promise<RespuestaPorCalificar[]> {
    const doc = await this.nucleo.docenteDe(usr.idUsuario)
    if (!doc) return []
    const ids = await this.nucleo.cursosDelDocente(doc.idDocente)
    if (!ids.length) return []
    const filas = await this.db
      .select({
        idRespuesta: respuestas.idRespuesta,
        idIntento: intentos.idIntento,
        idEstudiante: matriculas.idEstudiante,
        evaluacion: evaluaciones.titulo,
        curso: cursos.nombre,
        enunciado: preguntas.enunciado,
        puntajeMaximo: preguntas.puntaje,
        textoRespuesta: respuestas.textoRespuesta,
        fechaEntrega: intentos.fechaEntrega,
        fechaInicio: intentos.fechaInicio,
      })
      .from(respuestas)
      .innerJoin(intentos, eq(intentos.idIntento, respuestas.idIntento))
      .innerJoin(preguntas, eq(preguntas.idPregunta, respuestas.idPregunta))
      .innerJoin(evaluaciones, eq(evaluaciones.idEvaluacion, intentos.idEvaluacion))
      .innerJoin(cursos, eq(cursos.idCurso, evaluaciones.idCurso))
      .innerJoin(matriculas, eq(matriculas.idMatricula, intentos.idMatricula))
      .where(
        and(
          eq(intentos.estado, 'ENTREGADO'),
          isNull(respuestas.puntaje),
          inArray(evaluaciones.idCurso, ids),
        ),
      )
      .orderBy(intentos.fechaEntrega, respuestas.idRespuesta)
    const nombres = await this.nucleo.nombresEstudiantes(filas.map((f) => f.idEstudiante))
    return filas.map((f) => ({
      idRespuesta: f.idRespuesta,
      idIntento: f.idIntento,
      estudiante: nombres.get(f.idEstudiante) ?? '—',
      evaluacion: f.evaluacion,
      curso: f.curso,
      enunciado: f.enunciado,
      puntajeMaximo: f.puntajeMaximo,
      textoRespuesta: f.textoRespuesta ?? '',
      fechaEntrega: iso(f.fechaEntrega ?? f.fechaInicio),
    }))
  }

  async calificar(usr: UsuarioToken, idRespuesta: number, puntaje: number, observacion?: string) {
    const [fila] = await this.db
      .select({
        r: respuestas,
        idCurso: evaluaciones.idCurso,
        maximo: preguntas.puntaje,
        tipo: preguntas.tipo,
        estado: intentos.estado,
      })
      .from(respuestas)
      .innerJoin(intentos, eq(intentos.idIntento, respuestas.idIntento))
      .innerJoin(evaluaciones, eq(evaluaciones.idEvaluacion, intentos.idEvaluacion))
      .innerJoin(preguntas, eq(preguntas.idPregunta, respuestas.idPregunta))
      .where(eq(respuestas.idRespuesta, idRespuesta))
    if (!fila) throw noEncontrado('Respuesta no encontrada')
    await this.nucleo.exigirDocenteDelCurso(usr.idUsuario, fila.idCurso)
    if (fila.estado === 'EN_CURSO') throw reglaNegocio('El intento aún no se entrega')
    if (puntaje < 0 || puntaje > fila.maximo) {
      throw validacion(`El puntaje va de 0 a ${fila.maximo}`)
    }
    await this.db.transaction(async (tx) => {
      await tx
        .update(respuestas)
        .set({ puntaje, observacion: observacion || null })
        .where(eq(respuestas.idRespuesta, idRespuesta))
      await this.recalcular(tx, fila.r.idIntento, usr.idUsuario)
    })
    const [dto] = await this.aIntentos([await this.intento(fila.r.idIntento)])
    return dto
  }
}
