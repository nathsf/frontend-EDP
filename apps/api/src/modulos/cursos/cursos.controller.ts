import { Body, Controller, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common'
import {
  asignarDocentesSchema,
  cursoFormSchema,
  type AsignarDocentesInput,
  type CursoFormInput,
} from '@escuela/shared'
import { z } from 'zod'
import { Publico, Roles, UsuarioActual, type UsuarioToken } from '../../common/decoradores'
import { IdPipe } from '../../common/id.pipe'
import { cuerpo } from '../../common/zod.pipe'
import { NucleoService } from '../../nucleo/nucleo.service'
import { CursosService } from './cursos.service'

const prerrequisitosSchema = z.object({ idsCursos: z.array(z.number().int().positive()) })

@Controller()
export class CursosController {
  constructor(
    private readonly cursos: CursosService,
    private readonly nucleo: NucleoService,
  ) {}

  /** Catálogo público: solo cursos publicados o en curso. */
  @Publico()
  @Get('cursos')
  catalogo(
    @Query('buscar') buscar?: string,
    @Query('nivel') nivel?: string,
    @Query('modalidad') modalidad?: string,
    @Query('programa') programa?: string,
  ) {
    return this.cursos.catalogo({ buscar, nivel, modalidad, programa })
  }

  @Publico()
  @Get('cursos/codigo/:codigo')
  porCodigo(@Param('codigo') codigo: string) {
    return this.cursos.porCodigo(codigo)
  }

  @Get('cursos/:id')
  async uno(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    await this.nucleo.exigirAccesoCurso(usr, id)
    return this.nucleo.aCurso(await this.nucleo.cursoPorId(id))
  }

  @Roles('ADMIN')
  @Get('admin/cursos')
  todos() {
    return this.cursos.todos()
  }

  @Roles('DOCENTE')
  @Get('mis-cursos-docente')
  misCursos(@UsuarioActual() usr: UsuarioToken) {
    return this.cursos.delDocente(usr.idUsuario)
  }

  @Roles('ADMIN')
  @Post('cursos')
  crear(@Body(cuerpo(cursoFormSchema)) d: CursoFormInput) {
    return this.cursos.crear(d)
  }

  @Roles('ADMIN')
  @Patch('cursos/:id')
  editar(@Param('id', IdPipe) id: number, @Body(cuerpo(cursoFormSchema)) d: CursoFormInput) {
    return this.cursos.editar(id, d)
  }

  @Roles('ADMIN')
  @Post('cursos/:id/publicar')
  @HttpCode(200)
  publicar(@Param('id', IdPipe) id: number) {
    return this.cursos.publicar(id)
  }

  @Roles('ADMIN')
  @Post('cursos/:id/cancelar')
  @HttpCode(200)
  cancelar(@Param('id', IdPipe) id: number) {
    return this.cursos.cancelar(id)
  }

  @Roles('ADMIN')
  @Put('cursos/:id/docentes')
  docentes(
    @Param('id', IdPipe) id: number,
    @Body(cuerpo(asignarDocentesSchema)) d: AsignarDocentesInput,
  ) {
    return this.cursos.asignarDocentes(id, d)
  }

  @Roles('ADMIN')
  @Put('cursos/:id/prerrequisitos')
  prerrequisitos(
    @Param('id', IdPipe) id: number,
    @Body(cuerpo(prerrequisitosSchema)) d: z.infer<typeof prerrequisitosSchema>,
  ) {
    return this.cursos.asignarPrerrequisitos(id, d.idsCursos)
  }
}
