import { Body, Controller, Get, Param, Patch, Post, Put } from '@nestjs/common'
import {
  ESTADOS_ASISTENCIA,
  ESTADOS_SESION,
  grabacionFormSchema,
  sesionFormSchema,
  type GrabacionFormInput,
  type SesionFormInput,
} from '@escuela/shared'
import { z } from 'zod'
import { Roles, UsuarioActual, type UsuarioToken } from '../../common/decoradores'
import { IdPipe } from '../../common/id.pipe'
import { cuerpo } from '../../common/zod.pipe'
import { SesionesService } from './sesiones.service'

const estadoSchema = z.object({ estado: z.enum(ESTADOS_SESION) })
const asistenciasSchema = z.object({
  asistencias: z
    .array(
      z.object({ idMatricula: z.number().int().positive(), estado: z.enum(ESTADOS_ASISTENCIA) }),
    )
    .max(500),
})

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

  @Roles('DOCENTE')
  @Get('sesiones/:id/asistencias')
  asistencias(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    return this.sesiones.asistenciasDe(usr, id)
  }

  @Roles('DOCENTE')
  @Put('sesiones/:id/asistencias')
  registrar(
    @Param('id', IdPipe) id: number,
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(asistenciasSchema)) d: z.infer<typeof asistenciasSchema>,
  ) {
    return this.sesiones.registrarAsistencias(usr, id, d.asistencias)
  }

  @Roles('ESTUDIANTE')
  @Get('mis-asistencias/:idCurso')
  misAsistencias(@Param('idCurso', IdPipe) idCurso: number, @UsuarioActual() usr: UsuarioToken) {
    return this.sesiones.misAsistencias(usr, idCurso)
  }
}
