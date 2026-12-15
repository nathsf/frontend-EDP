import { Body, Controller, Get, Param, Patch, Post, Put, Query } from '@nestjs/common'
import {
  cambioEstadoMatriculaSchema,
  crearMatriculaSchema,
  finalizarMatriculaSchema,
  type CambioEstadoMatriculaInput,
  type CrearMatriculaInput,
  type FinalizarMatriculaInput,
} from '@escuela/shared'
import { z } from 'zod'
import { Roles, UsuarioActual, type UsuarioToken } from '../../common/decoradores'
import { IdPipe } from '../../common/id.pipe'
import { cuerpo } from '../../common/zod.pipe'
import { MatriculasService } from './matriculas.service'

const masivaSchema = z.object({
  idsEstudiantes: z.array(z.number().int().positive()).min(1).max(200),
})
const progresoSchema = z.object({ completada: z.boolean() })

@Controller()
export class MatriculasController {
  constructor(private readonly matriculas: MatriculasService) {}

  @Roles('ESTUDIANTE')
  @Post('matriculas')
  crear(
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(crearMatriculaSchema)) d: CrearMatriculaInput,
  ) {
    return this.matriculas.autoMatricula(usr, d.idCurso)
  }

  @Roles('ESTUDIANTE')
  @Get('mis-matriculas')
  mias(@UsuarioActual() usr: UsuarioToken) {
    return this.matriculas.mias(usr)
  }

  @Roles('ADMIN')
  @Get('matriculas')
  listar(@Query('idCurso') idCurso?: string, @Query('estado') estado?: string) {
    return this.matriculas.listar({ idCurso: idCurso ? Number(idCurso) || -1 : undefined, estado })
  }

  @Roles('ADMIN', 'ESTUDIANTE')
  @Patch('matriculas/:id/estado')
  estado(
    @Param('id', IdPipe) id: number,
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(cambioEstadoMatriculaSchema)) d: CambioEstadoMatriculaInput,
  ) {
    return this.matriculas.cambiarEstado(usr, id, d.estado, d.codigo)
  }

  @Roles('DOCENTE', 'ADMIN')
  @Get('cursos/:id/matriculas')
  delCurso(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    return this.matriculas.delCurso(usr, id)
  }

  @Roles('ADMIN')
  @Post('cursos/:id/matriculas')
  masiva(
    @Param('id', IdPipe) id: number,
    @Body(cuerpo(masivaSchema)) d: z.infer<typeof masivaSchema>,
  ) {
    return this.matriculas.matriculaMasiva(id, d.idsEstudiantes)
  }

  @Roles('DOCENTE', 'ADMIN')
  @Patch('matriculas/:id/finalizar')
  finalizar(
    @Param('id', IdPipe) id: number,
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(finalizarMatriculaSchema)) d: FinalizarMatriculaInput,
  ) {
    return this.matriculas.finalizar(usr, id, d.notaFinal)
  }

  @Roles('ESTUDIANTE')
  @Get('matriculas/:id/progreso')
  progreso(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    return this.matriculas.progreso(usr, id)
  }

  @Roles('ESTUDIANTE')
  @Put('matriculas/:id/progreso/:idLeccion')
  marcar(
    @Param('id', IdPipe) id: number,
    @Param('idLeccion', IdPipe) idLeccion: number,
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(progresoSchema)) d: z.infer<typeof progresoSchema>,
  ) {
    return this.matriculas.marcarLeccion(usr, id, idLeccion, d.completada)
  }
}
