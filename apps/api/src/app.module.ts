import { type DynamicModule, Module } from '@nestjs/common'
import { ConfigModule } from './config/config.module'
import type { Entorno } from './config/entorno'
import { DatabaseModule } from './database/database.module'
import { AuthModule } from './modulos/auth/auth.module'
import { AgendaModule } from './modulos/agenda/agenda.module'
import { AnunciosModule } from './modulos/anuncios/anuncios.module'
import { CatalogosModule } from './modulos/catalogos/catalogos.module'
import { CertificadosModule } from './modulos/certificados/certificados.module'
import { ContenidoModule } from './modulos/contenido/contenido.module'
import { CursosModule } from './modulos/cursos/cursos.module'
import { EvaluacionesModule } from './modulos/evaluaciones/evaluaciones.module'
import { MatriculasModule } from './modulos/matriculas/matriculas.module'
import { PagosModule } from './modulos/pagos/pagos.module'
import { SesionesModule } from './modulos/sesiones/sesiones.module'
import { UsuariosModule } from './modulos/usuarios/usuarios.module'
import { NucleoModule } from './nucleo/nucleo.module'

@Module({})
export class AppModule {
  static con(entorno: Entorno): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.con(entorno),
        DatabaseModule,
        NucleoModule,
        AuthModule,
        AgendaModule,
        AnunciosModule,
        CatalogosModule,
        CertificadosModule,
        ContenidoModule,
        CursosModule,
        EvaluacionesModule,
        MatriculasModule,
        PagosModule,
        SesionesModule,
        UsuariosModule,
      ],
    }
  }
}
