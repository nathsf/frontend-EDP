import { Body, Controller, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common'
import {
  accesoCursosSchema,
  generarCronogramasSchema,
  planPagoFormSchema,
  registrarPagoSchema,
  reprogramarCuotaSchema,
  revisarPagoSchema,
  type AccesoCursosInput,
  type GenerarCronogramasInput,
  type PlanPagoFormInput,
  type RegistrarPagoInput,
  type ReprogramarCuotaInput,
  type RevisarPagoInput,
} from '@escuela/shared'
import { Roles, UsuarioActual, type UsuarioToken } from '../../common/decoradores'
import { IdPipe } from '../../common/id.pipe'
import { cuerpo } from '../../common/zod.pipe'
import { PagosService } from './pagos.service'

@Controller()
export class PagosController {
  constructor(private readonly pagos: PagosService) {}

  @Roles('ADMIN')
  @Get('admin/planes-pago')
  planes() {
    return this.pagos.planes()
  }

  @Roles('ADMIN')
  @Put('programas/:id/plan-pago')
  guardarPlanPrograma(
    @Param('id', IdPipe) id: number,
    @Body(cuerpo(planPagoFormSchema)) d: PlanPagoFormInput,
  ) {
    return this.pagos.guardarPlan({ tipo: 'PROGRAMA', id }, d)
  }

  /** Genera el cronograma de varios estudiantes; devuelve el resultado de cada uno. */
  @Roles('ADMIN')
  @Post('programas/:id/cronogramas')
  generarPrograma(
    @Param('id', IdPipe) id: number,
    @Body(cuerpo(generarCronogramasSchema)) d: GenerarCronogramasInput,
  ) {
    return this.pagos.generar({ tipo: 'PROGRAMA', id }, d)
  }

  @Roles('ADMIN')
  @Put('cursos/:id/plan-pago')
  guardarPlanCurso(
    @Param('id', IdPipe) id: number,
    @Body(cuerpo(planPagoFormSchema)) d: PlanPagoFormInput,
  ) {
    return this.pagos.guardarPlan({ tipo: 'CURSO', id }, d)
  }

  /** Genera el cronograma de varios estudiantes; devuelve el resultado de cada uno. */
  @Roles('ADMIN')
  @Post('cursos/:id/cronogramas')
  generarCurso(
    @Param('id', IdPipe) id: number,
    @Body(cuerpo(generarCronogramasSchema)) d: GenerarCronogramasInput,
  ) {
    return this.pagos.generar({ tipo: 'CURSO', id }, d)
  }

  /** Lo que se le cobrará al estudiante si se matricula en el curso. */
  @Roles('ESTUDIANTE')
  @Get('cursos/:id/cobro')
  cobro(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    return this.pagos.cobroPropio(usr, id)
  }

  @Roles('ADMIN')
  @Get('cronogramas')
  listar() {
    return this.pagos.listar()
  }

  @Roles('ESTUDIANTE')
  @Get('mis-cronogramas')
  mios(@UsuarioActual() usr: UsuarioToken) {
    return this.pagos.mios(usr)
  }

  @Roles('ADMIN')
  @Post('cronogramas/:id/anular')
  @HttpCode(200)
  anular(@Param('id', IdPipe) id: number) {
    return this.pagos.anular(id)
  }

  /** Deshabilita o habilita a mano el curso, o todos los del programa, para ese estudiante. */
  @Roles('ADMIN')
  @Patch('cronogramas/:id/acceso')
  acceso(@Param('id', IdPipe) id: number, @Body(cuerpo(accesoCursosSchema)) d: AccesoCursosInput) {
    return this.pagos.cambiarAcceso(id, d.cursosDeshabilitados)
  }

  @Roles('ADMIN')
  @Patch('cuotas/:id')
  reprogramar(
    @Param('id', IdPipe) id: number,
    @Body(cuerpo(reprogramarCuotaSchema)) d: ReprogramarCuotaInput,
  ) {
    return this.pagos.reprogramar(id, d.fechaVencimiento)
  }

  @Roles('ADMIN', 'ESTUDIANTE')
  @Post('cuotas/:id/pagos')
  registrar(
    @Param('id', IdPipe) id: number,
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(registrarPagoSchema)) d: RegistrarPagoInput,
  ) {
    return this.pagos.registrar(usr, id, d)
  }

  @Roles('ADMIN')
  @Post('pagos/:id/revisar')
  @HttpCode(200)
  revisar(
    @Param('id', IdPipe) id: number,
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(revisarPagoSchema)) d: RevisarPagoInput,
  ) {
    return this.pagos.revisar(usr, id, d)
  }

  @Roles('ADMIN', 'ESTUDIANTE')
  @Get('pagos/:id/comprobante')
  comprobante(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    return this.pagos.comprobante(usr, id)
  }
}
