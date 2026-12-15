import { Inject, Injectable } from '@nestjs/common'
import { type EstadoMatricula, TRANSICIONES_MATRICULA } from '@escuela/shared'
import { and, count, eq, inArray } from 'drizzle-orm'
import type { UsuarioToken } from '../../common/decoradores'
import { duplicado, ErrorApi, noEncontrado, reglaNegocio, sinPermiso } from '../../common/errores'
import { DB, type Db, type Tx } from '../../database/conexion'
import {
  cursoPrerrequisitos,
  cursos,
  lecciones,
  matriculas,
  modulos,
  progresoLecciones,
} from '../../database/schema'
import { NucleoService } from '../../nucleo/nucleo.service'
import { VerificacionesService } from '../../nucleo/verificaciones.service'
import { CertificadosService } from '../certificados/certificados.service'

@Injectable()
export class MatriculasService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly nucleo: NucleoService,
    private readonly verificaciones: VerificacionesService,
    private readonly certificados: CertificadosService,
  ) {}

  /**
   * Matricula (o reactiva) dentro de la transacción del llamador. El curso se bloquea
   * con SELECT … FOR UPDATE para que dos matrículas simultáneas no pasen el cupo
   * (lo que hacía trg_validar_capacidad).
   */
  private async matricular(
    tx: Tx,
    idEstudiante: number,
    idCurso: number,
    yaLlevado: string,
    yaMatriculado: string,
  ) {
    const [curso] = await tx.select().from(cursos).where(eq(cursos.idCurso, idCurso)).for('update')
    if (!curso) throw noEncontrado('Curso no encontrado')
    const [previa] = await tx
      .select()
      .from(matriculas)
      .where(and(eq(matriculas.idEstudiante, idEstudiante), eq(matriculas.idCurso, idCurso)))
    if (previa?.estado === 'ACTIVA') throw duplicado(yaMatriculado)
    if (previa?.estado === 'FINALIZADA') throw duplicado(yaLlevado)
    await this.validarPrerrequisitos(tx, idEstudiante, idCurso)
    await this.validarCupo(tx, idCurso, curso.capacidadMaxima)
    if (previa) {
      await tx
        .update(matriculas)
        .set({ estado: 'ACTIVA' })
        .where(eq(matriculas.idMatricula, previa.idMatricula))
      return previa.idMatricula
    }
    const [nueva] = await tx.insert(matriculas).values({ idEstudiante, idCurso }).$returningId()
    return nueva!.idMatricula
  }

  /** trg_validar_prerrequisitos */
  private async validarPrerrequisitos(tx: Tx, idEstudiante: number, idCurso: number) {
    const requisitos = await tx
      .select({ id: cursos.idCurso, codigo: cursos.codigo })
      .from(cursoPrerrequisitos)
      .innerJoin(cursos, eq(cursos.idCurso, cursoPrerrequisitos.idCursoRequisito))
      .where(eq(cursoPrerrequisitos.idCurso, idCurso))
    if (!requisitos.length) return
    const aprobados = await tx
      .select({ id: matriculas.idCurso })
      .from(matriculas)
      .where(
        and(
          eq(matriculas.idEstudiante, idEstudiante),
          eq(matriculas.resultado, 'APROBADO'),
          inArray(
            matriculas.idCurso,
            requisitos.map((r) => r.id),
          ),
        ),
      )
    const faltan = requisitos.filter((r) => !aprobados.some((a) => a.id === r.id))
    if (faltan.length) {
      throw new ErrorApi(
        409,
        'PRERREQUISITOS_PENDIENTES',
        `El estudiante no ha aprobado los cursos prerrequisito (${faltan.map((f) => f.codigo).join(', ')})`,
      )
    }
  }

  /** Cuenta matrículas ACTIVAS; el curso ya está bloqueado por el llamador. */
  private async validarCupo(tx: Tx, idCurso: number, capacidad: number) {
    const [r] = await tx
      .select({ n: count() })
      .from(matriculas)
      .where(and(eq(matriculas.idCurso, idCurso), eq(matriculas.estado, 'ACTIVA')))
    if ((r?.n ?? 0) >= capacidad) {
      throw new ErrorApi(409, 'CUPO_LLENO', 'El curso alcanzó su capacidad máxima')
    }
  }

  async autoMatricula(usr: UsuarioToken, idCurso: number) {
    const est = await this.nucleo.exigirEstudiante(usr.idUsuario)
    const c = await this.nucleo.cursoPorId(idCurso)
    if (c.estado !== 'PUBLICADO' && c.estado !== 'EN_CURSO') {
      throw reglaNegocio('El curso no está abierto a matrícula')
    }
    const id = await this.db.transaction((tx) =>
      this.matricular(
        tx,
        est.idEstudiante,
        idCurso,
        'Ya llevaste este curso',
        'Ya estás matriculado en este curso',
      ),
    )
    return this.nucleo.aMatricula(await this.nucleo.matriculaPorId(id))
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
        await this.db.transaction((tx) =>
          this.matricular(
            tx,
            idEstudiante,
            idCurso,
            'Ya está matriculado en este curso',
            'Ya está matriculado en este curso',
          ),
        )
        resultados.push({ idEstudiante, estudiante, ok: true, mensaje: 'Matriculado' })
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
    const id = await this.db.transaction(async (tx) => {
      const [m] = await tx.select().from(matriculas).where(eq(matriculas.idMatricula, idMatricula))
      if (!m) throw noEncontrado('Matrícula no encontrada')
      if (!esAdmin) {
        // El estudiante solo puede retirarse de su propia matrícula.
        const est = await this.nucleo.estudianteDe(usr.idUsuario, tx)
        if (m.idEstudiante !== est?.idEstudiante || nuevo !== 'RETIRADA') {
          throw sinPermiso('No permitido')
        }
      }
      if (!TRANSICIONES_MATRICULA[m.estado].includes(nuevo) || nuevo === 'FINALIZADA') {
        throw reglaNegocio(`No se puede pasar de ${m.estado} a ${nuevo}`)
      }
      // Suspender o retirar a un alumno exige el código enviado al correo del admin.
      if (esAdmin && (nuevo === 'SUSPENDIDA' || nuevo === 'RETIRADA')) {
        await this.verificaciones.consumir(usr.idUsuario, codigo, tx)
      }
      if (nuevo === 'ACTIVA') {
        // Reactivar vuelve a validar el cupo, con el curso bloqueado.
        const [c] = await tx
          .select()
          .from(cursos)
          .where(eq(cursos.idCurso, m.idCurso))
          .for('update')
        await this.validarCupo(tx, m.idCurso, c!.capacidadMaxima)
      }
      await tx
        .update(matriculas)
        .set({ estado: nuevo })
        .where(eq(matriculas.idMatricula, idMatricula))
      return idMatricula
    })
    return this.nucleo.aMatricula(await this.nucleo.matriculaPorId(id))
  }

  /** Cierre con nota final: calcula APROBADO/DESAPROBADO y emite o anula el certificado. */
  async finalizar(usr: UsuarioToken, idMatricula: number, notaFinal: number) {
    const m0 = await this.nucleo.matriculaPorId(idMatricula)
    if (!usr.roles.includes('ADMIN')) {
      await this.nucleo.exigirDocenteDelCurso(usr.idUsuario, m0.idCurso, true)
    }
    await this.db.transaction(async (tx) => {
      const [m] = await tx
        .select()
        .from(matriculas)
        .where(eq(matriculas.idMatricula, idMatricula))
        .for('update')
      if (m!.estado !== 'ACTIVA' && m!.estado !== 'FINALIZADA') {
        throw reglaNegocio('Solo se finalizan matrículas activas')
      }
      const curso = await this.nucleo.cursoPorId(m!.idCurso, tx)
      const cambios = {
        estado: 'FINALIZADA' as const,
        notaFinal,
        resultado:
          notaFinal >= curso.notaAprobatoria ? ('APROBADO' as const) : ('DESAPROBADO' as const),
        fechaFinalizacion: new Date(),
      }
      await tx.update(matriculas).set(cambios).where(eq(matriculas.idMatricula, idMatricula))
      await this.certificados.sincronizar({ ...m!, ...cambios }, tx)
    })
    return this.nucleo.aMatricula(await this.nucleo.matriculaPorId(idMatricula))
  }

  // ---------- Avance ----------

  private async matriculaPropia(usr: UsuarioToken, idMatricula: number) {
    const m = await this.nucleo.matriculaPorId(idMatricula).catch(() => null)
    const est = await this.nucleo.estudianteDe(usr.idUsuario)
    if (!m || m.idEstudiante !== est?.idEstudiante) throw noEncontrado('Matrícula no encontrada')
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
