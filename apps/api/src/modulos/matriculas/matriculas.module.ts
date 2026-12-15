import { Module } from '@nestjs/common'
import { CertificadosModule } from '../certificados/certificados.module'
import { MatriculasController } from './matriculas.controller'
import { MatriculasService } from './matriculas.service'

@Module({
  imports: [CertificadosModule],
  controllers: [MatriculasController],
  providers: [MatriculasService],
})
export class MatriculasModule {}
