import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common'
import {
  calificarRespuestaSchema,
  evaluacionFormSchema,
  preguntaFormSchema,
  respuestaInputSchema,
  type CalificarRespuestaInput,
  type EvaluacionFormInput,
  type PreguntaFormInput,
  type RespuestaInput,
} from '@escuela/shared'
import { Roles, UsuarioActual, type UsuarioToken } from '../../common/decoradores'
import { IdPipe } from '../../common/id.pipe'
import { cuerpo } from '../../common/zod.pipe'
import { EvaluacionesService } from './evaluaciones.service'

@Controller()
export class EvaluacionesController {
  constructor(private readonly ev: EvaluacionesService) {}

  @Get('cursos/:id/evaluaciones')
  delCurso(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    return this.ev.delCurso(usr, id)
  }

  @Get('evaluaciones/:id')
  una(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    return this.ev.una(usr, id)
  }

  @Roles('DOCENTE')
  @Post('cursos/:id/evaluaciones')
  crear(
    @Param('id', IdPipe) id: number,
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(evaluacionFormSchema)) d: EvaluacionFormInput,
  ) {
    return this.ev.crear(usr, id, d)
  }

  @Roles('DOCENTE')
  @Post('evaluaciones/:id/preguntas')
  agregarPregunta(
    @Param('id', IdPipe) id: number,
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(preguntaFormSchema)) d: PreguntaFormInput,
  ) {
    return this.ev.agregarPregunta(usr, id, d)
  }

  @Roles('DOCENTE')
  @Patch('preguntas/:id')
  editarPregunta(
    @Param('id', IdPipe) id: number,
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(preguntaFormSchema)) d: PreguntaFormInput,
  ) {
    return this.ev.editarPregunta(usr, id, d)
  }

  @Roles('DOCENTE')
  @Delete('preguntas/:id')
  eliminarPregunta(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    return this.ev.eliminarPregunta(usr, id)
  }

  @Roles('DOCENTE')
  @Post('evaluaciones/:id/publicar')
  @HttpCode(200)
  publicar(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    return this.ev.publicar(usr, id)
  }

  @Roles('DOCENTE')
  @Post('evaluaciones/:id/cerrar')
  @HttpCode(200)
  cerrar(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    return this.ev.cerrar(usr, id)
  }

  @Roles('ESTUDIANTE')
  @Get('evaluaciones/:id/mis-intentos')
  misIntentosDe(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    return this.ev.misIntentosDe(usr, id)
  }

  @Roles('ESTUDIANTE')
  @Get('mis-intentos')
  misIntentos(@UsuarioActual() usr: UsuarioToken) {
    return this.ev.misIntentos(usr)
  }

  @Roles('ESTUDIANTE')
  @Post('evaluaciones/:id/intentos')
  iniciar(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    return this.ev.iniciar(usr, id)
  }

  @Roles('ESTUDIANTE')
  @Get('intentos/:id/respuestas')
  respuestas(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    return this.ev.respuestasDe(usr, id)
  }

  @Roles('ESTUDIANTE')
  @Put('intentos/:id/respuestas/:idPregunta')
  responder(
    @Param('id', IdPipe) id: number,
    @Param('idPregunta', IdPipe) idPregunta: number,
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(respuestaInputSchema)) d: RespuestaInput,
  ) {
    return this.ev.guardarRespuesta(usr, id, idPregunta, d)
  }

  @Roles('ESTUDIANTE')
  @Post('intentos/:id/entregar')
  @HttpCode(200)
  entregar(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    return this.ev.entregar(usr, id)
  }

  @Roles('DOCENTE')
  @Get('por-calificar')
  porCalificar(@UsuarioActual() usr: UsuarioToken) {
    return this.ev.porCalificar(usr)
  }

  @Roles('DOCENTE')
  @Patch('respuestas/:id/calificacion')
  calificar(
    @Param('id', IdPipe) id: number,
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(calificarRespuestaSchema)) d: CalificarRespuestaInput,
  ) {
    return this.ev.calificar(usr, id, d.puntaje, d.observacion)
  }
}
