import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common'
import {
  leccionFormSchema,
  materialFormSchema,
  moduloFormSchema,
  type LeccionFormInput,
  type MaterialFormInput,
  type ModuloFormInput,
} from '@escuela/shared'
import { z } from 'zod'
import { Roles, UsuarioActual, type UsuarioToken } from '../../common/decoradores'
import { IdPipe } from '../../common/id.pipe'
import { cuerpo } from '../../common/zod.pipe'
import { ContenidoService } from './contenido.service'

const ordenSchema = z.object({ ids: z.array(z.number().int().positive()).max(500) })
type Orden = z.infer<typeof ordenSchema>

@Controller()
export class ContenidoController {
  constructor(private readonly contenido: ContenidoService) {}

  @Get('cursos/:id/modulos')
  modulos(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    return this.contenido.leer(usr, id)
  }

  @Get('cursos/:id/materiales')
  materiales(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    return this.contenido.materialesDe(usr, id)
  }

  @Roles('DOCENTE')
  @Post('cursos/:id/modulos')
  crearModulo(
    @Param('id', IdPipe) id: number,
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(moduloFormSchema)) d: ModuloFormInput,
  ) {
    return this.contenido.crearModulo(usr, id, d)
  }

  @Roles('DOCENTE')
  @Patch('cursos/:id/modulos/orden')
  ordenarModulos(
    @Param('id', IdPipe) id: number,
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(ordenSchema)) d: Orden,
  ) {
    return this.contenido.ordenarModulos(usr, id, d.ids)
  }

  @Roles('DOCENTE')
  @Patch('modulos/:id')
  editarModulo(
    @Param('id', IdPipe) id: number,
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(moduloFormSchema)) d: ModuloFormInput,
  ) {
    return this.contenido.editarModulo(usr, id, d)
  }

  @Roles('DOCENTE')
  @Delete('modulos/:id')
  eliminarModulo(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    return this.contenido.eliminarModulo(usr, id)
  }

  @Roles('DOCENTE')
  @Patch('modulos/:id/lecciones/orden')
  ordenarLecciones(
    @Param('id', IdPipe) id: number,
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(ordenSchema)) d: Orden,
  ) {
    return this.contenido.ordenarLecciones(usr, id, d.ids)
  }

  @Roles('DOCENTE')
  @Post('modulos/:id/lecciones')
  crearLeccion(
    @Param('id', IdPipe) id: number,
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(leccionFormSchema)) d: LeccionFormInput,
  ) {
    return this.contenido.crearLeccion(usr, id, d)
  }

  @Roles('DOCENTE')
  @Patch('lecciones/:id')
  editarLeccion(
    @Param('id', IdPipe) id: number,
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(leccionFormSchema)) d: LeccionFormInput,
  ) {
    return this.contenido.editarLeccion(usr, id, d)
  }

  @Roles('DOCENTE')
  @Delete('lecciones/:id')
  eliminarLeccion(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    return this.contenido.eliminarLeccion(usr, id)
  }

  @Roles('DOCENTE')
  @Post('lecciones/:id/materiales')
  crearMaterial(
    @Param('id', IdPipe) id: number,
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(materialFormSchema)) d: MaterialFormInput,
  ) {
    return this.contenido.crearMaterial(usr, id, d)
  }

  @Roles('DOCENTE')
  @Delete('materiales/:id')
  eliminarMaterial(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    return this.contenido.eliminarMaterial(usr, id)
  }
}
