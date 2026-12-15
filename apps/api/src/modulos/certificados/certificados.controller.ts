import { Controller, Get, HttpCode, Param, Post } from '@nestjs/common'
import { Publico, Roles, UsuarioActual, type UsuarioToken } from '../../common/decoradores'
import { IdPipe } from '../../common/id.pipe'
import { CertificadosService } from './certificados.service'

@Controller()
export class CertificadosController {
  constructor(private readonly certificados: CertificadosService) {}

  @Roles('ESTUDIANTE')
  @Get('mis-certificados')
  mios(@UsuarioActual() usr: UsuarioToken) {
    return this.certificados.delUsuario(usr.idUsuario)
  }

  @Roles('ADMIN')
  @Get('certificados')
  todos() {
    return this.certificados.listar()
  }

  @Roles('ADMIN')
  @Post('certificados/:id/anular')
  @HttpCode(200)
  anular(@Param('id', IdPipe) id: number) {
    return this.certificados.anular(id)
  }

  @Roles('ADMIN')
  @Post('matriculas/:id/certificado')
  emitir(@Param('id', IdPipe) id: number) {
    return this.certificados.emitirManual(id)
  }

  @Publico()
  @Get('certificados/validar/:codigo')
  validar(@Param('codigo') codigo: string) {
    return this.certificados.validar(codigo)
  }
}
