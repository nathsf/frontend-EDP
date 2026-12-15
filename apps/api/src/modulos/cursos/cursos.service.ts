import { Inject, Injectable } from '@nestjs/common'
import type { AsignarDocentesInput, CursoFormInput, NivelCurso } from '@escuela/shared'
import { and, count, eq, inArray, like, ne, or } from 'drizzle-orm'
import { duplicado, ErrorApi, reglaNegocio, validacion } from '../../common/errores'
import { DB, type Db } from '../../database/conexion'
import {
  cursoDocentes,
  cursoPrerrequisitos,
  cursos,
  docentes,
  lecciones,
  modulos,
  programas,
} from '../../database/schema'
import { NucleoService } from '../../nucleo/nucleo.service'

const ABIERTO = or(eq(cursos.estado, 'PUBLICADO'), eq(cursos.estado, 'EN_CURSO'))

@Injectable()
export class CursosService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly nucleo: NucleoService,
  ) {}

  async catalogo(f: { buscar?: string; nivel?: string; modalidad?: string; programa?: string }) {
    const q = f.buscar?.trim()
    const filas = await this.db
      .select()
      .from(cursos)
      .where(
        and(
          ABIERTO,
          f.modalidad ? eq(cursos.modalidad, f.modalidad as 'MIXTO') : undefined,
          f.programa ? eq(cursos.idPrograma, Number(f.programa) || 0) : undefined,
          f.nivel ? eq(cursos.nivel, f.nivel as NivelCurso) : undefined,
          q ? or(like(cursos.nombre, `%${q}%`), like(cursos.codigo, `%${q}%`)) : undefined,
        ),
      )
      .orderBy(cursos.idCurso)
    return this.nucleo.aCursos(filas)
  }

  async porCodigo(codigo: string) {
    const [c] = await this.db
      .select()
      .from(cursos)
      .where(and(eq(cursos.codigo, codigo), ne(cursos.estado, 'BORRADOR')))
    if (!c) throw new ErrorApi(404, 'NO_ENCONTRADO', 'Curso no encontrado')
    return this.nucleo.aCurso(c)
  }

  async todos() {
    return this.nucleo.aCursos(await this.db.select().from(cursos).orderBy(cursos.idCurso))
  }

  async delDocente(idUsuario: number) {
    const doc = await this.nucleo.docenteDe(idUsuario)
    if (!doc) return []
    const ids = await this.nucleo.cursosDelDocente(doc.idDocente)
    if (!ids.length) return []
    return this.nucleo.aCursos(
      await this.db
        .select()
        .from(cursos)
        .where(inArray(cursos.idCurso, ids))
        .orderBy(cursos.idCurso),
    )
  }

  async crear(d: CursoFormInput) {
    await this.validarDatos(d)
    const [nuevo] = await this.db
      .insert(cursos)
      .values({ ...this.columnas(d), estado: 'BORRADOR' })
      .$returningId()
    return this.nucleo.aCurso(await this.nucleo.cursoPorId(nuevo!.idCurso))
  }

  async editar(idCurso: number, d: CursoFormInput) {
    await this.nucleo.cursoPorId(idCurso)
    await this.validarDatos(d, idCurso)
    await this.db.update(cursos).set(this.columnas(d)).where(eq(cursos.idCurso, idCurso))
    return this.nucleo.aCurso(await this.nucleo.cursoPorId(idCurso))
  }

  private columnas(d: CursoFormInput) {
    return {
      codigo: d.codigo,
      nombre: d.nombre,
      descripcion: d.descripcion || null,
      nivel: d.nivel,
      modalidad: d.modalidad,
      duracionHoras: d.duracionHoras,
      capacidadMaxima: d.capacidadMaxima,
      notaAprobatoria: d.notaAprobatoria,
      fechaInicio: d.fechaInicio.slice(0, 10),
      fechaFin: d.fechaFin.slice(0, 10),
      idPrograma: d.idPrograma ?? null,
    }
  }

  private async validarDatos(d: CursoFormInput, excepto?: number) {
    const [otro] = await this.db
      .select({ id: cursos.idCurso })
      .from(cursos)
      .where(eq(cursos.codigo, d.codigo))
    if (otro && otro.id !== excepto) throw duplicado('Ya existe un curso con ese código')
    if (d.idPrograma) {
      const [p] = await this.db
        .select({ id: programas.idPrograma })
        .from(programas)
        .where(eq(programas.idPrograma, d.idPrograma))
      if (!p) throw new ErrorApi(422, 'REFERENCIA_INVALIDA', 'El programa no existe')
    }
  }

  async publicar(idCurso: number) {
    const c = await this.nucleo.cursoPorId(idCurso)
    if (c.estado !== 'BORRADOR') throw reglaNegocio('Solo se publica un curso en borrador')
    const faltas: string[] = []
    const [resp] = await this.db
      .select({ n: count() })
      .from(cursoDocentes)
      .where(and(eq(cursoDocentes.idCurso, idCurso), eq(cursoDocentes.esResponsable, true)))
    if (!resp?.n) faltas.push('un docente responsable')
    const [mods] = await this.db
      .select({ n: count() })
      .from(modulos)
      .where(eq(modulos.idCurso, idCurso))
    if (!mods?.n) faltas.push('al menos un módulo')
    const [lecs] = await this.db
      .select({ n: count() })
      .from(lecciones)
      .innerJoin(modulos, eq(modulos.idModulo, lecciones.idModulo))
      .where(eq(modulos.idCurso, idCurso))
    if (!lecs?.n) faltas.push('al menos una lección')
    if (faltas.length) throw reglaNegocio(`Para publicar falta: ${faltas.join(', ')}`)
    await this.db.update(cursos).set({ estado: 'PUBLICADO' }).where(eq(cursos.idCurso, idCurso))
    return this.nucleo.aCurso(await this.nucleo.cursoPorId(idCurso))
  }

  async cancelar(idCurso: number) {
    const c = await this.nucleo.cursoPorId(idCurso)
    if (c.estado === 'FINALIZADO' || c.estado === 'CANCELADO') {
      throw reglaNegocio('El curso ya terminó')
    }
    await this.db.update(cursos).set({ estado: 'CANCELADO' }).where(eq(cursos.idCurso, idCurso))
    return this.nucleo.aCurso(await this.nucleo.cursoPorId(idCurso))
  }

  async asignarDocentes(idCurso: number, d: AsignarDocentesInput) {
    await this.nucleo.cursoPorId(idCurso)
    const ids = d.docentes.map((x) => x.idDocente)
    if (new Set(ids).size !== ids.length) throw validacion('Hay docentes repetidos')
    const existen = await this.db
      .select({ id: docentes.idDocente })
      .from(docentes)
      .where(inArray(docentes.idDocente, ids))
    if (existen.length !== ids.length) {
      throw new ErrorApi(422, 'REFERENCIA_INVALIDA', 'Algún docente no existe')
    }
    await this.db.transaction(async (tx) => {
      await tx.delete(cursoDocentes).where(eq(cursoDocentes.idCurso, idCurso))
      await tx.insert(cursoDocentes).values(d.docentes.map((x) => ({ idCurso, ...x })))
    })
    return this.nucleo.aCurso(await this.nucleo.cursoPorId(idCurso))
  }

  async asignarPrerrequisitos(idCurso: number, idsCursos: number[]) {
    await this.nucleo.cursoPorId(idCurso)
    const ids = [...new Set(idsCursos)]
    if (ids.includes(idCurso)) {
      throw new ErrorApi(422, 'RESTRICCION', 'Un curso no puede ser prerrequisito de sí mismo')
    }
    const todos = await this.db.select().from(cursoPrerrequisitos)
    const existentes = ids.length
      ? await this.db
          .select({ id: cursos.idCurso, codigo: cursos.codigo })
          .from(cursos)
          .where(inArray(cursos.idCurso, ids))
      : []
    if (existentes.length !== ids.length) {
      throw new ErrorApi(422, 'REFERENCIA_INVALIDA', 'Algún curso prerrequisito no existe')
    }
    // Regla [App]: evitar ciclos (A pide B y B pide A, directa o indirectamente).
    const requisitosDe = (id: number) =>
      todos.filter((p) => p.idCurso === id).map((p) => p.idCursoRequisito)
    const alcanza = (desde: number, buscado: number, vistos = new Set<number>()): boolean => {
      if (desde === buscado) return true
      if (vistos.has(desde)) return false
      vistos.add(desde)
      return requisitosDe(desde).some((p) => alcanza(p, buscado, vistos))
    }
    const ciclo = ids.find((id) => alcanza(id, idCurso))
    if (ciclo) {
      const codigo = existentes.find((e) => e.id === ciclo)?.codigo
      throw reglaNegocio(`${codigo} ya depende de este curso: se formaría un ciclo`)
    }
    await this.db.transaction(async (tx) => {
      await tx.delete(cursoPrerrequisitos).where(eq(cursoPrerrequisitos.idCurso, idCurso))
      if (ids.length) {
        await tx
          .insert(cursoPrerrequisitos)
          .values(ids.map((idCursoRequisito) => ({ idCurso, idCursoRequisito })))
      }
    })
    return this.nucleo.aCurso(await this.nucleo.cursoPorId(idCurso))
  }
}
