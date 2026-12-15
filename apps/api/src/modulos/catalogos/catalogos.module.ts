import { Module } from '@nestjs/common'
import { CatalogosController } from './catalogos.controller'
import { IdentidadService } from './identidad.service'

@Module({ controllers: [CatalogosController], providers: [IdentidadService] })
export class CatalogosModule {}
