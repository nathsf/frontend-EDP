import { Inject, Injectable } from '@nestjs/common'
import type { LeccionFormInput, MaterialFormInput, Modulo, ModuloFormInput } from '@escuela/shared'
import { and, asc, count, eq, inArray, max } from 'drizzle-orm'
import type { UsuarioToken } from '../../common/decoradores'
import { noEncontrado, reglaNegocio, validacion } from '../../common/errores'
import { DB, type Db, type DbOTx } from '../../database/conexion'
import { lecciones, materiales, modulos } from '../../database/schema'
import { NucleoService } from '../../nucleo/nucleo.service'

@Injectable()
export class ContenidoService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly nucleo: NucleoService,
  ) {}

  async modulosDe(idCurso: number, db: DbOTx = this.db): Promise<Modulo[]> {
    const mods = await db
      .select()
      .from(modulos)
      .where(eq(modulos.idCurso, idCurso))
      .orderBy(asc(modulos.orden), asc(modulos.idModulo))
    if (!mods.length) return []
    const lecs = await db
      .select()
      .from(lecciones)
      .where(
        inArray(
          lecciones.idModulo,
          mods.map((m) => m.idModulo),
        ),
      )
      .orderBy(asc(lecciones.orden), asc(lecciones.idLeccion))
    return mods.map((m) => ({ ...m, lecciones: lecs.filter((l) => l.idModulo === m.idModulo) }))
  }

  async leer(usr: UsuarioToken, idCurso: number) {
    await this.nucleo.exigirAccesoCurso(usr, idCurso)
    return this.modulosDe(idCurso)
  }

  async materialesDe(usr: UsuarioToken, idCurso: number) {
    await this.nucleo.exigirAccesoCurso(usr, idCurso)
    return this.db
      .select()
      .from(materiales)
      .where(eq(materiales.idCurso, idCurso))
      .orderBy(materiales.idMaterial)
  }

  private async modulo(idModulo: number) {
    const [m] = await this.db.select().from(modulos).where(eq(modulos.idModulo, idModulo))
    if (!m) throw noEncontrado('Módulo no encontrado')
    return m
  }

  private async leccion(idLeccion: number) {
    const [l] = await this.db
      .select({ l: lecciones, idCurso: modulos.idCurso })
      .from(lecciones)
      .innerJoin(modulos, eq(modulos.idModulo, lecciones.idModulo))
      .where(eq(lecciones.idLeccion, idLeccion))
    if (!l) throw noEncontrado('Lección no encontrada')
    return l
  }

  async crearModulo(usr: UsuarioToken, idCurso: number, d: ModuloFormInput) {
    await this.nucleo.cursoPorId(idCurso)
    await this.nucleo.exigirDocenteDelCurso(usr.idUsuario, idCurso)
    await this.db.transaction(async (tx) => {
      const [r] = await tx
        .select({ n: max(modulos.orden) })
        .from(modulos)
        .where(eq(modulos.idCurso, idCurso))
      await tx.insert(modulos).values({
        idCurso,
        titulo: d.titulo,
        descripcion: d.descripcion || null,
        orden: (r?.n ?? 0) + 1,
      })
    })
    return this.modulosDe(idCurso)
  }

  async editarModulo(usr: UsuarioToken, idModulo: number, d: ModuloFormInput) {
    const m = await this.modulo(idModulo)
    await this.nucleo.exigirDocenteDelCurso(usr.idUsuario, m.idCurso)
    await this.db
      .update(modulos)
      .set({ titulo: d.titulo, descripcion: d.descripcion || null })
      .where(eq(modulos.idModulo, idModulo))
    return this.modulosDe(m.idCurso)
  }

  async eliminarModulo(usr: UsuarioToken, idModulo: number) {
    const m = await this.modulo(idModulo)
    await this.nucleo.exigirDocenteDelCurso(usr.idUsuario, m.idCurso)
    const [r] = await this.db
      .select({ n: count() })
      .from(lecciones)
      .where(eq(lecciones.idModulo, idModulo))
    if (r?.n) throw reglaNegocio('Primero elimina o mueve las lecciones del módulo')
    await this.db.transaction(async (tx) => {
      await tx.delete(modulos).where(eq(modulos.idModulo, idModulo))
      const resto = await tx
        .select({ id: modulos.idModulo })
        .from(modulos)
        .where(eq(modulos.idCurso, m.idCurso))
        .orderBy(asc(modulos.orden))
      for (const [i, x] of resto.entries()) {
        await tx
          .update(modulos)
          .set({ orden: i + 1 })
          .where(eq(modulos.idModulo, x.id))
      }
    })
    return this.modulosDe(m.idCurso)
  }

  /** Reordena en una transacción: recibe la lista completa de ids en el nuevo orden. */
  async ordenarModulos(usr: UsuarioToken, idCurso: number, ids: number[]) {
    await this.nucleo.cursoPorId(idCurso)
    await this.nucleo.exigirDocenteDelCurso(usr.idUsuario, idCurso)
    await this.db.transaction(async (tx) => {
      for (const [i, idModulo] of ids.entries()) {
        await tx
          .update(modulos)
          .set({ orden: i + 1 })
          .where(and(eq(modulos.idModulo, idModulo), eq(modulos.idCurso, idCurso)))
      }
    })
    return this.modulosDe(idCurso)
  }

  async ordenarLecciones(usr: UsuarioToken, idModulo: number, ids: number[]) {
    const m = await this.modulo(idModulo)
    await this.nucleo.exigirDocenteDelCurso(usr.idUsuario, m.idCurso)
    await this.db.transaction(async (tx) => {
      for (const [i, idLeccion] of ids.entries()) {
        await tx
          .update(lecciones)
          .set({ orden: i + 1 })
          .where(and(eq(lecciones.idLeccion, idLeccion), eq(lecciones.idModulo, idModulo)))
      }
    })
    return this.modulosDe(m.idCurso)
  }

  private columnasLeccion(d: LeccionFormInput) {
    if (d.urlContenido && !/^https?:\/\//i.test(d.urlContenido)) {
      throw validacion('La URL debe empezar con http:// o https://')
    }
    return {
      titulo: d.titulo,
      tipo: d.tipo,
      contenido: d.contenido || null,
      urlContenido: d.urlContenido || null,
      duracionMinutos: d.duracionMinutos ?? null,
    }
  }

  async crearLeccion(usr: UsuarioToken, idModulo: number, d: LeccionFormInput) {
    const m = await this.modulo(idModulo)
    await this.nucleo.exigirDocenteDelCurso(usr.idUsuario, m.idCurso)
    await this.db.transaction(async (tx) => {
      const [r] = await tx
        .select({ n: max(lecciones.orden) })
        .from(lecciones)
        .where(eq(lecciones.idModulo, idModulo))
      await tx
        .insert(lecciones)
        .values({ idModulo, ...this.columnasLeccion(d), orden: (r?.n ?? 0) + 1 })
    })
    return this.modulosDe(m.idCurso)
  }

  async editarLeccion(usr: UsuarioToken, idLeccion: number, d: LeccionFormInput) {
    const { idCurso } = await this.leccion(idLeccion)
    await this.nucleo.exigirDocenteDelCurso(usr.idUsuario, idCurso)
    await this.db
      .update(lecciones)
      .set(this.columnasLeccion(d))
      .where(eq(lecciones.idLeccion, idLeccion))
    return this.modulosDe(idCurso)
  }

  async eliminarLeccion(usr: UsuarioToken, idLeccion: number) {
    const { l, idCurso } = await this.leccion(idLeccion)
    await this.nucleo.exigirDocenteDelCurso(usr.idUsuario, idCurso)
    await this.db.transaction(async (tx) => {
      // El progreso y los materiales de la lección se borran en cascada.
      await tx.delete(lecciones).where(eq(lecciones.idLeccion, idLeccion))
      const resto = await tx
        .select({ id: lecciones.idLeccion })
        .from(lecciones)
        .where(eq(lecciones.idModulo, l.idModulo))
        .orderBy(asc(lecciones.orden))
      for (const [i, x] of resto.entries()) {
        await tx
          .update(lecciones)
          .set({ orden: i + 1 })
          .where(eq(lecciones.idLeccion, x.id))
      }
    })
    return this.modulosDe(idCurso)
  }

  async crearMaterial(usr: UsuarioToken, idLeccion: number, d: MaterialFormInput) {
    const { idCurso } = await this.leccion(idLeccion)
    await this.nucleo.exigirDocenteDelCurso(usr.idUsuario, idCurso)
    if (!/^https?:\/\//i.test(d.url)) throw validacion('La URL debe empezar con http:// o https://')
    const [nuevo] = await this.db
      .insert(materiales)
      .values({
        idCurso,
        idLeccion,
        titulo: d.titulo,
        url: d.url,
        tipoArchivo: d.tipoArchivo || null,
      })
      .$returningId()
    const [mt] = await this.db
      .select()
      .from(materiales)
      .where(eq(materiales.idMaterial, nuevo!.idMaterial))
    return mt
  }

  async eliminarMaterial(usr: UsuarioToken, idMaterial: number) {
    const [mt] = await this.db
      .select()
      .from(materiales)
      .where(eq(materiales.idMaterial, idMaterial))
    if (!mt) throw noEncontrado('Material no encontrado')
    await this.nucleo.exigirDocenteDelCurso(usr.idUsuario, mt.idCurso)
    await this.db.delete(materiales).where(eq(materiales.idMaterial, idMaterial))
    return { ok: true }
  }
}
