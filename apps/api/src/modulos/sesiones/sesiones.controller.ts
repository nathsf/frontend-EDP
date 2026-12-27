import { Body, Controller, Get, Param, Patch, Post, Put, Query } from '@nestjs/common'
import {
  ESTADOS_SESION,
  filtroAsistenciasSchema,
  grabacionFormSchema,
  guardarAsistenciasSchema,
  sesionFormSchema,
  type FiltroAsistencias,
  type GrabacionFormInput,
  type GuardarAsistenciasInput,
  type SesionFormInput,
} from '@escuela/shared'
import { z } from 'zod'
import { Roles, UsuarioActual, type UsuarioToken } from '../../common/decoradores'
import { IdPipe } from '../../common/id.pipe'
import { cuerpo } from '../../common/zod.pipe'
import { SesionesService } from './sesiones.service'

const estadoSchema = z.object({ estado: z.enum(ESTADOS_SESION) })

@Controller()
export class SesionesController {
  constructor(private readonly sesiones: SesionesService) {}

  @Get('cursos/:id/sesiones')
  delCurso(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    return this.sesiones.delCurso(usr, id)
  }

  @Get('mis-sesiones')
  mias(@UsuarioActual() usr: UsuarioToken) {
    return this.sesiones.mias(usr)
  }

  @Roles('DOCENTE')
  @Post('cursos/:id/sesiones')
  crear(
    @Param('id', IdPipe) id: number,
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(sesionFormSchema)) d: SesionFormInput,
  ) {
    return this.sesiones.crear(usr, id, d)
  }

  @Roles('DOCENTE')
  @Patch('sesiones/:id/estado')
  estado(
    @Param('id', IdPipe) id: number,
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(estadoSchema)) d: z.infer<typeof estadoSchema>,
  ) {
    return this.sesiones.cambiarEstado(usr, id, d.estado)
  }

  @Roles('DOCENTE')
  @Patch('sesiones/:id/grabacion')
  grabacion(
    @Param('id', IdPipe) id: number,
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(grabacionFormSchema)) d: GrabacionFormInput,
  ) {
    return this.sesiones.grabacion(usr, id, d)
  }

  @Roles('ADMIN')
  @Get('admin/asistencias')
  asistenciasAdmin(@Query(cuerpo(filtroAsistenciasSchema)) filtro: FiltroAsistencias) {
    return this.sesiones.asistenciasPorSesion(filtro)
  }

  @Roles('DOCENTE', 'ADMIN')
  @Get('sesiones/:id/asistencias')
  asistencias(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    return this.sesiones.asistenciasDe(usr, id)
  }

  @Roles('DOCENTE')
  @Put('sesiones/:id/asistencias')
  registrar(
    @Param('id', IdPipe) id: number,
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(guardarAsistenciasSchema)) d: GuardarAsistenciasInput,
  ) {
    return this.sesiones.registrarAsistencias(usr, id, d.asistencias)
  }

  @Roles('DOCENTE')
  @Get('cursos/:id/asistencias')
  registro(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    return this.sesiones.registroDelCurso(usr, id)
  }

  @Roles('ESTUDIANTE')
  @Get('mis-asistencias/:idCurso')
  misAsistencias(@Param('idCurso', IdPipe) idCurso: number, @UsuarioActual() usr: UsuarioToken) {
    return this.sesiones.misAsistencias(usr, idCurso)
  }
}
