import { Module } from '@nestjs/common'
import { CertificadosModule } from '../certificados/certificados.module'
import { PagosModule } from '../pagos/pagos.module'
import { MatriculasController } from './matriculas.controller'
import { MatriculasService } from './matriculas.service'

@Module({
  imports: [CertificadosModule, PagosModule],
  controllers: [MatriculasController],
  providers: [MatriculasService],
})
export class MatriculasModule {}
