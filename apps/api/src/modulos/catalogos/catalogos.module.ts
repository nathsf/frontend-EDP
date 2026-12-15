import { Module } from '@nestjs/common'
import { ENTORNO } from '../../config/entorno'
import { CatalogosController } from './catalogos.controller'
import { crearProveedor, IdentidadService, PROVEEDOR_IDENTIDAD } from './identidad.service'

@Module({
  controllers: [CatalogosController],
  providers: [
    IdentidadService,
    { provide: PROVEEDOR_IDENTIDAD, inject: [ENTORNO], useFactory: crearProveedor },
  ],
})
export class CatalogosModule {}
