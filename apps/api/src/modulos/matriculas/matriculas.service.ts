import { Inject, Injectable } from '@nestjs/common'
import type { EstadoMatricula } from '@escuela/shared'
import { and, eq } from 'drizzle-orm'
import type { UsuarioToken } from '../../common/decoradores'
import { ErrorApi, noEncontrado, reglaNegocio, sinPermiso } from '../../common/errores'
import { DB, type Db } from '../../database/conexion'
import {
  cambiarEstadoMatricula,
  finalizarMatricula,
  matricularEstudiante,
} from '../../database/procedimientos'
import { lecciones, matriculas, modulos, progresoLecciones } from '../../database/schema'
import { NucleoService } from '../../nucleo/nucleo.service'
import { VerificacionesService } from '../../nucleo/verificaciones.service'
import { CertificadosService } from '../certificados/certificados.service'
import { PagosService } from '../pagos/pagos.service'

@Injectable()
export class MatriculasService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly nucleo: NucleoService,
    private readonly verificaciones: VerificacionesService,
    private readonly certificados: CertificadosService,
    private readonly pagos: PagosService,
  ) {}

  async autoMatricula(usr: UsuarioToken, idCurso: number) {
    const est = await this.nucleo.exigirEstudiante(usr.idUsuario)
    await this.nucleo.exigirCursoHabilitado(est.idEstudiante, idCurso)
    const { id } = await this.matricular(est.idEstudiante, idCurso, false)
    return this.nucleo.aMatricula(await this.nucleo.matriculaPorId(id))
  }

  /** Matrícula y cronograma de pagos van juntos: si uno falla, no queda ninguno. */
  private matricular(idEstudiante: number, idCurso: number, porAdmin: boolean) {
    return this.db.transaction(async (tx) => {
      await this.pagos.bloquearEstudiantes(tx, [idEstudiante])
      const id = await matricularEstudiante(tx, { idEstudiante, idCurso, porAdmin })
      return { id, conCronograma: await this.pagos.generarAlMatricular(tx, idEstudiante, idCurso) }
    })
  }

  /** El admin matricula estudiantes existentes; cupo y prerrequisitos siguen valiendo. */
  async matriculaMasiva(idCurso: number, idsEstudiantes: number[]) {
    const c = await this.nucleo.cursoPorId(idCurso)
    if (c.estado === 'FINALIZADO' || c.estado === 'CANCELADO') {
      throw reglaNegocio('El curso ya terminó o fue cancelado')
    }
    const nombres = await this.nucleo.nombresEstudiantes(idsEstudiantes)
    const resultados = []
    for (const idEstudiante of idsEstudiantes) {
      const estudiante = nombres.get(idEstudiante) ?? '—'
      try {
        if (!nombres.has(idEstudiante)) throw noEncontrado('Estudiante no encontrado')
        const { conCronograma } = await this.matricular(idEstudiante, idCurso, true)
        const mensaje = conCronograma ? 'Matriculado, con cronograma de pagos' : 'Matriculado'
        resultados.push({ idEstudiante, estudiante, ok: true, mensaje })
      } catch (e) {
        const mensaje = e instanceof ErrorApi ? e.message : 'No se pudo matricular'
        resultados.push({ idEstudiante, estudiante, ok: false, mensaje })
      }
    }
    return resultados
  }

  async mias(usr: UsuarioToken) {
    const est = await this.nucleo.estudianteDe(usr.idUsuario)
    if (!est) return []
    const filas = await this.db
      .select()
      .from(matriculas)
      .where(eq(matriculas.idEstudiante, est.idEstudiante))
      .orderBy(matriculas.idMatricula)
    return this.nucleo.aMatriculas(filas)
  }

  async listar(f: { idCurso?: number; estado?: string }) {
    const filas = await this.db
      .select()
      .from(matriculas)
      .where(
        and(
          f.idCurso ? eq(matriculas.idCurso, f.idCurso) : undefined,
          f.estado ? eq(matriculas.estado, f.estado as EstadoMatricula) : undefined,
        ),
      )
      .orderBy(matriculas.idMatricula)
    return this.nucleo.aMatriculas(filas)
  }

  async delCurso(usr: UsuarioToken, idCurso: number) {
    await this.nucleo.cursoPorId(idCurso)
    if (!usr.roles.includes('ADMIN')) {
      await this.nucleo.exigirDocenteDelCurso(usr.idUsuario, idCurso)
    }
    return this.listar({ idCurso })
  }

  async cambiarEstado(
    usr: UsuarioToken,
    idMatricula: number,
    nuevo: EstadoMatricula,
    codigo?: string,
  ) {
    const esAdmin = usr.roles.includes('ADMIN')
    const m = await this.nucleo.matriculaPorId(idMatricula)
    if (!esAdmin) {
      // El estudiante solo puede retirarse de su propia matrícula.
      const est = await this.nucleo.estudianteDe(usr.idUsuario)
      if (m.idEstudiante !== est?.idEstudiante || nuevo !== 'RETIRADA') {
        throw sinPermiso('No permitido')
      }
    }
    await this.db.transaction(async (tx) => {
      await cambiarEstadoMatricula(tx, idMatricula, nuevo)
      // Suspender o retirar a un alumno exige el código enviado al correo del admin.
      // Si el código no vale, la transacción se revierte y la matrícula no cambia.
      if (esAdmin && (nuevo === 'SUSPENDIDA' || nuevo === 'RETIRADA')) {
        await this.verificaciones.consumir(usr.idUsuario, codigo, tx)
      }
    })
    return this.nucleo.aMatricula(await this.nucleo.matriculaPorId(idMatricula))
  }

  /** Cierre con nota final: la base calcula APROBADO/DESAPROBADO y el API emite o anula el certificado. */
  async finalizar(usr: UsuarioToken, idMatricula: number, notaFinal: number) {
    const m0 = await this.nucleo.matriculaPorId(idMatricula)
    if (!usr.roles.includes('ADMIN')) {
      await this.nucleo.exigirDocenteDelCurso(usr.idUsuario, m0.idCurso, true)
    }
    await this.db.transaction(async (tx) => {
      await finalizarMatricula(tx, idMatricula, notaFinal)
      await this.certificados.sincronizar(await this.nucleo.matriculaPorId(idMatricula, tx), tx)
    })
    return this.nucleo.aMatricula(await this.nucleo.matriculaPorId(idMatricula))
  }

  // ---------- Avance ----------

  private async matriculaPropia(usr: UsuarioToken, idMatricula: number) {
    const m = await this.nucleo.matriculaPorId(idMatricula).catch(() => null)
    const est = await this.nucleo.estudianteDe(usr.idUsuario)
    if (!m || m.idEstudiante !== est?.idEstudiante) throw noEncontrado('Matrícula no encontrada')
    await this.nucleo.exigirCursoHabilitado(m.idEstudiante, m.idCurso)
    return m
  }

  async progreso(usr: UsuarioToken, idMatricula: number) {
    const m = await this.matriculaPropia(usr, idMatricula)
    const filas = await this.db
      .select({ id: progresoLecciones.idLeccion })
      .from(progresoLecciones)
      .where(
        and(
          eq(progresoLecciones.idMatricula, m.idMatricula),
          eq(progresoLecciones.completada, true),
        ),
      )
    return filas.map((f) => f.id)
  }

  async marcarLeccion(
    usr: UsuarioToken,
    idMatricula: number,
    idLeccion: number,
    completada: boolean,
  ) {
    const m = await this.matriculaPropia(usr, idMatricula)
    if (m.estado !== 'ACTIVA') throw sinPermiso('Tu matrícula no está activa')
    // trg_progreso_validar_*: la lección debe ser del curso de la matrícula.
    const [l] = await this.db
      .select({ idCurso: modulos.idCurso })
      .from(lecciones)
      .innerJoin(modulos, eq(modulos.idModulo, lecciones.idModulo))
      .where(eq(lecciones.idLeccion, idLeccion))
    if (!l || l.idCurso !== m.idCurso) {
      throw reglaNegocio('La lección no pertenece al curso de la matrícula')
    }
    const valores = { completada, fechaCompletado: completada ? new Date() : null }
    await this.db
      .insert(progresoLecciones)
      .values({ idMatricula, idLeccion, ...valores })
      .onDuplicateKeyUpdate({ set: valores })
    const avance = await this.nucleo.avances([m])
    return { porcentajeAvance: avance.get(m.idMatricula) ?? 0 }
  }
}
