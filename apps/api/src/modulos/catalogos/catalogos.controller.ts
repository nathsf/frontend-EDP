import { Body, Controller, Delete, Get, Inject, Ip, Param, Patch, Post } from '@nestjs/common'
import { type Programa, type ProgramaFormInput, programaFormSchema } from '@escuela/shared'
import { and, asc, count, eq, inArray, or } from 'drizzle-orm'
import { z } from 'zod'
import { Publico, Roles } from '../../common/decoradores'
import { duplicado, noEncontrado, reglaNegocio } from '../../common/errores'
import { IdPipe } from '../../common/id.pipe'
import { cuerpo } from '../../common/zod.pipe'
import { DB, type Db } from '../../database/conexion'
import {
  cronogramasPago,
  cursos,
  planesPago,
  programas,
  tiposDocumento,
  usuarios,
} from '../../database/schema'
import { IdentidadService } from './identidad.service'

@Controller()
export class CatalogosController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly identidad: IdentidadService,
  ) {}

  // ---- tipos de documento ----

  @Publico()
  @Get('tipos-documento')
  tiposActivos() {
    return this.db
      .select()
      .from(tiposDocumento)
      .where(eq(tiposDocumento.activo, true))
      .orderBy(tiposDocumento.idTipoDocumento)
  }

  @Roles('ADMIN')
  @Get('admin/tipos-documento')
  async tiposAdmin() {
    const [tipos, usos] = await Promise.all([
      this.db.select().from(tiposDocumento).orderBy(tiposDocumento.idTipoDocumento),
      this.db
        .select({ id: usuarios.idTipoDocumento, n: count() })
        .from(usuarios)
        .groupBy(usuarios.idTipoDocumento),
    ])
    return tipos.map((t) => ({
      ...t,
      usuarios: usos.find((u) => u.id === t.idTipoDocumento)?.n ?? 0,
    }))
  }

  @Roles('ADMIN')
  @Patch('tipos-documento/:id')
  async cambiarTipo(
    @Param('id', IdPipe) id: number,
    @Body(cuerpo(z.object({ activo: z.boolean() }))) d: { activo: boolean },
  ) {
    await this.db
      .update(tiposDocumento)
      .set({ activo: d.activo })
      .where(eq(tiposDocumento.idTipoDocumento, id))
    const [t] = await this.db
      .select()
      .from(tiposDocumento)
      .where(eq(tiposDocumento.idTipoDocumento, id))
    if (!t) throw noEncontrado('Tipo de documento no encontrado')
    return t
  }

  /** En producción la consulta la hace el API con un proveedor autorizado, nunca el navegador. */
  @Publico()
  @Get('consultas/:tipo/:numero')
  consultar(@Param('tipo') tipo: string, @Param('numero') numero: string, @Ip() ip: string) {
    return this.identidad.consultar(tipo, numero, ip)
  }

  // ---- programas (módulos padre que agrupan cursos) ----

  @Publico()
  @Get('programas')
  programasPublicos() {
    return this.listarProgramas(true)
  }

  @Roles('ADMIN')
  @Get('admin/programas')
  programasAdmin() {
    return this.listarProgramas(false)
  }

  @Roles('ADMIN')
  @Post('programas')
  async crearPrograma(@Body(cuerpo(programaFormSchema)) d: ProgramaFormInput) {
    await this.exigirNombreLibre(d.nombre)
    const [{ n }] = (await this.db.select({ n: count() }).from(programas)) as [{ n: number }]
    const [nuevo] = await this.db
      .insert(programas)
      .values({ nombre: d.nombre, descripcion: d.descripcion || null, orden: n + 1 })
      .$returningId()
    return this.programa(nuevo!.idPrograma)
  }

  @Roles('ADMIN')
  @Patch('programas/:id')
  async editarPrograma(
    @Param('id', IdPipe) id: number,
    @Body(cuerpo(programaFormSchema)) d: ProgramaFormInput,
  ) {
    await this.programa(id)
    await this.exigirNombreLibre(d.nombre, id)
    await this.db
      .update(programas)
      .set({ nombre: d.nombre, descripcion: d.descripcion || null })
      .where(eq(programas.idPrograma, id))
    return this.programa(id)
  }

  @Roles('ADMIN')
  @Delete('programas/:id')
  async eliminarPrograma(@Param('id', IdPipe) id: number) {
    await this.programa(id)
    const [{ n }] = (await this.db
      .select({ n: count() })
      .from(cursos)
      .where(eq(cursos.idPrograma, id))) as [{ n: number }]
    if (n) throw reglaNegocio('Primero mueve los cursos de este programa a otro')
    const [cobro] = await this.db
      .select({ id: cronogramasPago.idCronograma })
      .from(cronogramasPago)
      .where(eq(cronogramasPago.idPrograma, id))
      .limit(1)
    if (cobro) throw reglaNegocio('La especialidad tiene cronogramas de pago')
    await this.db.delete(planesPago).where(eq(planesPago.idPrograma, id))
    await this.db.delete(programas).where(eq(programas.idPrograma, id))
    return { ok: true }
  }

  private async exigirNombreLibre(nombre: string, excepto?: number) {
    // La intercalación utf8mb4_unicode_ci compara sin distinguir mayúsculas.
    const [p] = await this.db
      .select({ id: programas.idPrograma })
      .from(programas)
      .where(eq(programas.nombre, nombre))
    if (p && p.id !== excepto) throw duplicado('Ya existe un programa con ese nombre')
  }

  private async programa(id: number): Promise<Programa> {
    const [p] = await this.listarProgramas(false, id)
    if (!p) throw noEncontrado('Programa no encontrado')
    return p
  }

  private async listarProgramas(soloPublicados: boolean, id?: number): Promise<Programa[]> {
    const filas = await this.db
      .select()
      .from(programas)
      .where(id ? eq(programas.idPrograma, id) : undefined)
      .orderBy(asc(programas.orden), asc(programas.idPrograma))
    if (!filas.length) return []
    const cs = await this.db
      .select({
        idCurso: cursos.idCurso,
        codigo: cursos.codigo,
        nombre: cursos.nombre,
        idPrograma: cursos.idPrograma,
      })
      .from(cursos)
      .where(
        and(
          inArray(
            cursos.idPrograma,
            filas.map((p) => p.idPrograma),
          ),
          soloPublicados
            ? or(eq(cursos.estado, 'PUBLICADO'), eq(cursos.estado, 'EN_CURSO'))
            : undefined,
        ),
      )
      .orderBy(cursos.idCurso)
    return filas.map((p) => ({
      idPrograma: p.idPrograma,
      nombre: p.nombre,
      descripcion: p.descripcion,
      orden: p.orden,
      cursos: cs.filter((c) => c.idPrograma === p.idPrograma).map(({ idPrograma: _p, ...c }) => c),
    }))
  }
}
