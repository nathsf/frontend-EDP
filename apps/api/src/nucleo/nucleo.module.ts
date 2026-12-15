import { Global, Module } from '@nestjs/common'
import { CorreoService } from './correo.service'
import { DocumentosService } from './documentos.service'
import { NucleoService } from './nucleo.service'
import { VerificacionesService } from './verificaciones.service'

@Global()
@Module({
  providers: [NucleoService, DocumentosService, CorreoService, VerificacionesService],
  exports: [NucleoService, DocumentosService, CorreoService, VerificacionesService],
})
export class NucleoModule {}
