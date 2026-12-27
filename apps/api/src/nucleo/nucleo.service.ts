import { Inject, Injectable } from '@nestjs/common'
import type { Curso, DocenteResumen, Matricula, Rol, Usuario } from '@escuela/shared'
import { and, count, eq, inArray, or, type SQL } from 'drizzle-orm'
import type { UsuarioToken } from '../common/decoradores'
import { noEncontrado, sinPermiso } from '../common/errores'
import { iso, isoONulo } from '../common/fechas'
import { DB, type Db, type DbOTx } from '../database/conexion'
import {
  cronogramasPago,
  cursoDocentes,
  cursoPrerrequisitos,
  cursos,
  docentes,
  estudiantes,
  lecciones,
  matriculas,
  modulos,
  programas,
  progresoLecciones,
  usuarioRoles,
  usuarios,
} from '../database/schema'

export type CursoFila = typeof cursos.$inferSelect
export type MatriculaFila = typeof matriculas.$inferSelect
type UsuarioFila = typeof usuarios.$inferSelect

export const nombreCompleto = (u: { nombres: string; apellidos: string }) =>
  `${u.nombres} ${u.apellidos}`

/**
 * Consultas y reglas de acceso que comparten todos los módulos: quién es docente o
 * estudiante, quién puede ver un curso y cómo se arma cada respuesta del contrato.
 */
@Injectable()
export class NucleoService {
  constructor(@Inject(DB) readonly db: Db) {}

  // ---------- Usuarios ----------

  async rolesDe(idUsuario: number, db: DbOTx = this.db): Promise<Rol[]> {
    const filas = await db
      .select({ rol: usuarioRoles.rol })
      .from(usuarioRoles)
      .where(eq(usuarioRoles.idUsuario, idUsuario))
    return filas.map((f) => f.rol)
  }

  async usuariosPublicos(filtro?: SQL, db: DbOTx = this.db): Promise<Usuario[]> {
    const filas = await db.select().from(usuarios).where(filtro).orderBy(usuarios.idUsuario)
    if (!filas.length) return []
    const roles = await db
      .select()
      .from(usuarioRoles)
      .where(
        inArray(
          usuarioRoles.idUsuario,
          filas.map((f) => f.idUsuario),
        ),
      )
    return filas.map((f) =>
      this.aUsuario(
        f,
        roles.filter((r) => r.idUsuario === f.idUsuario).map((r) => r.rol),
      ),
    )
  }

  async usuarioPublico(idUsuario: number, db: DbOTx = this.db): Promise<Usuario> {
    const [u] = await this.usuariosPublicos(eq(usuarios.idUsuario, idUsuario), db)
    if (!u) throw noEncontrado('Usuario no encontrado')
    return u
  }

  aUsuario(f: UsuarioFila, roles: Rol[]): Usuario {
    return {
      idUsuario: f.idUsuario,
      nombres: f.nombres,
      apellidos: f.apellidos,
      correo: f.correo,
      telefono: f.telefono,
      idTipoDocumento: f.idTipoDocumento,
      numeroDocumento: f.numeroDocumento,
      razonSocial: f.razonSocial,
      fotoUrl: f.fotoUrl,
      estado: f.estado,
      roles,
      ultimoAcceso: isoONulo(f.ultimoAcceso),
    }
  }

  async docenteDe(idUsuario: number, db: DbOTx = this.db) {
    const [d] = await db.select().from(docentes).where(eq(docentes.idUsuario, idUsuario))
    return d
  }

  async estudianteDe(idUsuario: number, db: DbOTx = this.db) {
    const [e] = await db.select().from(estudiantes).where(eq(estudiantes.idUsuario, idUsuario))
    return e
  }

  async exigirEstudiante(idUsuario: number, db: DbOTx = this.db) {
    const e = await this.estudianteDe(idUsuario, db)
    if (!e) throw sinPermiso('Tu cuenta no tiene perfil de estudiante')
    return e
  }

  /** Nombres por id de estudiante, en una sola consulta. */
  async nombresEstudiantes(ids: number[], db: DbOTx = this.db): Promise<Map<number, string>> {
    if (!ids.length) return new Map()
    const filas = await db
      .select({
        id: estudiantes.idEstudiante,
        nombres: usuarios.nombres,
        apellidos: usuarios.apellidos,
      })
      .from(estudiantes)
      .innerJoin(usuarios, eq(usuarios.idUsuario, estudiantes.idUsuario))
      .where(inArray(estudiantes.idEstudiante, [...new Set(ids)]))
    return new Map(filas.map((f) => [f.id, nombreCompleto(f)]))
  }

  async docentesResumen(filtro?: SQL, db: DbOTx = this.db): Promise<DocenteResumen[]> {
    const filas = await db
      .select({
        idDocente: docentes.idDocente,
        idUsuario: docentes.idUsuario,
        especialidad: docentes.especialidad,
        nombres: usuarios.nombres,
        apellidos: usuarios.apellidos,
        fotoUrl: usuarios.fotoUrl,
      })
      .from(docentes)
      .innerJoin(usuarios, eq(usuarios.idUsuario, docentes.idUsuario))
      .where(filtro)
      .orderBy(docentes.idDocente)
    return filas.map((f) => ({
      idDocente: f.idDocente,
      idUsuario: f.idUsuario,
      nombreCompleto: nombreCompleto(f),
      especialidad: f.especialidad,
      fotoUrl: f.fotoUrl,
    }))
  }

  // ---------- Cursos ----------

  async cursoPorId(idCurso: number, db: DbOTx = this.db): Promise<CursoFila> {
    const [c] = await db.select().from(cursos).where(eq(cursos.idCurso, idCurso))
    if (!c) throw noEncontrado('Curso no encontrado')
    return c
  }

  /** Arma la forma `Curso` del contrato para varias filas con pocas consultas. */
  async aCursos(filas: CursoFila[], db: DbOTx = this.db): Promise<Curso[]> {
    if (!filas.length) return []
    const ids = filas.map((c) => c.idCurso)
    const [progs, activas, prereqs, asignados] = await Promise.all([
      db.select().from(programas),
      db
        .select({ idCurso: matriculas.idCurso, n: count() })
        .from(matriculas)
        .where(and(inArray(matriculas.idCurso, ids), eq(matriculas.estado, 'ACTIVA')))
        .groupBy(matriculas.idCurso),
      db
        .select({
          idCurso: cursoPrerrequisitos.idCurso,
          idRequisito: cursos.idCurso,
          codigo: cursos.codigo,
          nombre: cursos.nombre,
        })
        .from(cursoPrerrequisitos)
        .innerJoin(cursos, eq(cursos.idCurso, cursoPrerrequisitos.idCursoRequisito))
        .where(inArray(cursoPrerrequisitos.idCurso, ids)),
      db
        .select({
          idCurso: cursoDocentes.idCurso,
          esResponsable: cursoDocentes.esResponsable,
          idDocente: docentes.idDocente,
          idUsuario: docentes.idUsuario,
          especialidad: docentes.especialidad,
          nombres: usuarios.nombres,
          apellidos: usuarios.apellidos,
          fotoUrl: usuarios.fotoUrl,
        })
        .from(cursoDocentes)
        .innerJoin(docentes, eq(docentes.idDocente, cursoDocentes.idDocente))
        .innerJoin(usuarios, eq(usuarios.idUsuario, docentes.idUsuario))
        .where(inArray(cursoDocentes.idCurso, ids))
        .orderBy(cursoDocentes.idDocente),
    ])
    return filas.map((c) => {
      const prog = progs.find((p) => p.idPrograma === c.idPrograma)
      const matriculasActivas = activas.find((a) => a.idCurso === c.idCurso)?.n ?? 0
      return {
        idCurso: c.idCurso,
        codigo: c.codigo,
        nombre: c.nombre,
        descripcion: c.descripcion,
        nivel: c.nivel,
        modalidad: c.modalidad,
        duracionHoras: c.duracionHoras,
        capacidadMaxima: c.capacidadMaxima,
        notaAprobatoria: c.notaAprobatoria,
        fechaInicio: c.fechaInicio,
        fechaFin: c.fechaFin,
        estado: c.estado,
        imagenUrl: c.imagenUrl,
        programa: prog ? { idPrograma: prog.idPrograma, nombre: prog.nombre } : null,
        matriculasActivas,
        cupoLleno: matriculasActivas >= c.capacidadMaxima,
        prerrequisitos: prereqs
          .filter((p) => p.idCurso === c.idCurso)
          .map((p) => ({ idCurso: p.idRequisito, codigo: p.codigo, nombre: p.nombre })),
        docentes: asignados
          .filter((d) => d.idCurso === c.idCurso)
          .map((d) => ({
            idDocente: d.idDocente,
            idUsuario: d.idUsuario,
            nombreCompleto: nombreCompleto(d),
            especialidad: d.especialidad,
            fotoUrl: d.fotoUrl,
            esResponsable: d.esResponsable,
          })),
      }
    })
  }

  async aCurso(fila: CursoFila, db: DbOTx = this.db): Promise<Curso> {
    const [c] = await this.aCursos([fila], db)
    return c!
  }

  /** Ids de los cursos asignados a un docente. */
  async cursosDelDocente(idDocente: number, db: DbOTx = this.db): Promise<number[]> {
    const filas = await db
      .select({ idCurso: cursoDocentes.idCurso })
      .from(cursoDocentes)
      .where(eq(cursoDocentes.idDocente, idDocente))
    return filas.map((f) => f.idCurso)
  }

  // ---------- Acceso ----------

  /** El usuario es docente asignado al curso (curso_docentes). */
  async exigirDocenteDelCurso(
    idUsuario: number,
    idCurso: number,
    soloResponsable = false,
    db: DbOTx = this.db,
  ) {
    const [asign] = await db
      .select({ idDocente: docentes.idDocente, esResponsable: cursoDocentes.esResponsable })
      .from(docentes)
      .innerJoin(
        cursoDocentes,
        and(eq(cursoDocentes.idDocente, docentes.idDocente), eq(cursoDocentes.idCurso, idCurso)),
      )
      .where(eq(docentes.idUsuario, idUsuario))
    if (!asign || (soloResponsable && !asign.esResponsable)) {
      throw sinPermiso(
        soloResponsable
          ? 'Solo el docente responsable puede hacer esto'
          : 'No estás asignado a este curso',
      )
    }
    return asign
  }

  /** Pares estudiante-curso cerrados por el administrador por pagos pendientes del curso o de su programa. */
  async cursosDeshabilitados(idsEstudiantes: number[], db: DbOTx = this.db) {
    if (!idsEstudiantes.length) return []
    return db
      .select({ idEstudiante: cronogramasPago.idEstudiante, idCurso: cursos.idCurso })
      .from(cronogramasPago)
      .innerJoin(
        cursos,
        or(
          eq(cursos.idPrograma, cronogramasPago.idPrograma),
          eq(cursos.idCurso, cronogramasPago.idCurso),
        ),
      )
      .where(
        and(
          inArray(cronogramasPago.idEstudiante, [...new Set(idsEstudiantes)]),
          eq(cronogramasPago.estado, 'VIGENTE'),
          eq(cronogramasPago.cursosDeshabilitados, true),
        ),
      )
  }

  async exigirCursoHabilitado(idEstudiante: number, idCurso: number, db: DbOTx = this.db) {
    const cerrados = await this.cursosDeshabilitados([idEstudiante], db)
    if (cerrados.some((c) => c.idCurso === idCurso)) {
      throw sinPermiso('Este curso está deshabilitado por pagos pendientes. Revisa "Mis pagos".')
    }
  }

  /** Matrículas activas del estudiante en cursos a los que puede entrar. */
  async matriculasConAcceso(idEstudiante: number, db: DbOTx = this.db): Promise<MatriculaFila[]> {
    const [filas, cerrados] = await Promise.all([
      db
        .select()
        .from(matriculas)
        .where(and(eq(matriculas.idEstudiante, idEstudiante), eq(matriculas.estado, 'ACTIVA'))),
      this.cursosDeshabilitados([idEstudiante], db),
    ])
    return filas.filter((m) => !cerrados.some((c) => c.idCurso === m.idCurso))
  }

  /** Matrícula del usuario en el curso (en cualquier estado); 403 si no hay o está deshabilitado. */
  async matriculaDe(
    idUsuario: number,
    idCurso: number,
    db: DbOTx = this.db,
  ): Promise<MatriculaFila> {
    const [m] = await db
      .select({ m: matriculas })
      .from(matriculas)
      .innerJoin(estudiantes, eq(estudiantes.idEstudiante, matriculas.idEstudiante))
      .where(and(eq(estudiantes.idUsuario, idUsuario), eq(matriculas.idCurso, idCurso)))
    if (!m) throw sinPermiso('No estás matriculado en este curso')
    await this.exigirCursoHabilitado(m.m.idEstudiante, idCurso, db)
    return m.m
  }

  /** Lectura de un curso: admin, docente asignado o estudiante matriculado. */
  async exigirAccesoCurso(usr: UsuarioToken, idCurso: number) {
    await this.cursoPorId(idCurso)
    if (usr.roles.includes('ADMIN')) return
    if (usr.roles.includes('DOCENTE')) {
      const ok = await this.exigirDocenteDelCurso(usr.idUsuario, idCurso).then(
        () => true,
        () => false,
      )
      if (ok) return
    }
    await this.matriculaDe(usr.idUsuario, idCurso)
  }

  esPersonal(usr: UsuarioToken) {
    return usr.roles.includes('DOCENTE') || usr.roles.includes('ADMIN')
  }

  // ---------- Matrículas ----------

  /** Porcentaje de lecciones completadas por matrícula (un decimal). */
  async avances(filas: MatriculaFila[], db: DbOTx = this.db): Promise<Map<number, number>> {
    const res = new Map<number, number>()
    if (!filas.length) return res
    const idsCurso = [...new Set(filas.map((m) => m.idCurso))]
    const totales = await db
      .select({ idCurso: modulos.idCurso, n: count() })
      .from(lecciones)
      .innerJoin(modulos, eq(modulos.idModulo, lecciones.idModulo))
      .where(inArray(modulos.idCurso, idsCurso))
      .groupBy(modulos.idCurso)
    const hechas = await db
      .select({ idMatricula: progresoLecciones.idMatricula, n: count() })
      .from(progresoLecciones)
      .where(
        and(
          inArray(
            progresoLecciones.idMatricula,
            filas.map((m) => m.idMatricula),
          ),
          eq(progresoLecciones.completada, true),
        ),
      )
      .groupBy(progresoLecciones.idMatricula)
    for (const m of filas) {
      const total = totales.find((t) => t.idCurso === m.idCurso)?.n ?? 0
      const h = hechas.find((x) => x.idMatricula === m.idMatricula)?.n ?? 0
      res.set(m.idMatricula, total ? Math.round((1000 * h) / total) / 10 : 0)
    }
    return res
  }

  async aMatriculas(filas: MatriculaFila[], db: DbOTx = this.db): Promise<Matricula[]> {
    if (!filas.length) return []
    const [nombres, cursosFilas, avance, cerrados] = await Promise.all([
      this.nombresEstudiantes(
        filas.map((m) => m.idEstudiante),
        db,
      ),
      db
        .select({ idCurso: cursos.idCurso, codigo: cursos.codigo, nombre: cursos.nombre })
        .from(cursos)
        .where(
          inArray(
            cursos.idCurso,
            filas.map((m) => m.idCurso),
          ),
        ),
      this.avances(filas, db),
      this.cursosDeshabilitados(
        filas.map((m) => m.idEstudiante),
        db,
      ),
    ])
    return filas.map((m) => {
      const c = cursosFilas.find((x) => x.idCurso === m.idCurso)!
      return {
        idMatricula: m.idMatricula,
        idCurso: m.idCurso,
        idEstudiante: m.idEstudiante,
        estudiante: nombres.get(m.idEstudiante) ?? '—',
        curso: { codigo: c.codigo, nombre: c.nombre },
        fechaMatricula: iso(m.fechaMatricula),
        estado: m.estado,
        notaFinal: m.notaFinal,
        resultado: m.resultado,
        fechaFinalizacion: isoONulo(m.fechaFinalizacion),
        porcentajeAvance: avance.get(m.idMatricula) ?? 0,
        deshabilitadaPorPago: cerrados.some(
          (x) => x.idEstudiante === m.idEstudiante && x.idCurso === m.idCurso,
        ),
      }
    })
  }

  async aMatricula(fila: MatriculaFila, db: DbOTx = this.db): Promise<Matricula> {
    const [m] = await this.aMatriculas([fila], db)
    return m!
  }

  async matriculaPorId(idMatricula: number, db: DbOTx = this.db): Promise<MatriculaFila> {
    const [m] = await db.select().from(matriculas).where(eq(matriculas.idMatricula, idMatricula))
    if (!m) throw noEncontrado('Matrícula no encontrada')
    return m
  }
}
