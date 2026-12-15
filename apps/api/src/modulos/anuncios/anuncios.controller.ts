import { Body, Controller, Get, Inject, Param, Post } from '@nestjs/common'
import { type Anuncio, type AnuncioFormInput, anuncioFormSchema } from '@escuela/shared'
import { and, desc, eq, gt, isNull, or } from 'drizzle-orm'
import { Roles, UsuarioActual, type UsuarioToken } from '../../common/decoradores'
import { validacion } from '../../common/errores'
import { aFecha, iso, isoONulo } from '../../common/fechas'
import { IdPipe } from '../../common/id.pipe'
import { cuerpo } from '../../common/zod.pipe'
import { DB, type Db } from '../../database/conexion'
import { anuncios, usuarios } from '../../database/schema'
import { nombreCompleto, NucleoService } from '../../nucleo/nucleo.service'

/** Imagen: URL https o, mientras no haya subida a S3/R2, una data URL de imagen reducida. */
const IMAGEN_VALIDA = /^(https:\/\/|data:image\/(png|jpe?g|webp|gif);base64,)/i
const MAX_IMAGEN = 2_000_000

@Controller()
export class AnunciosController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly nucleo: NucleoService,
  ) {}

  private async listar(idCurso: number, idAnuncio?: number): Promise<Anuncio[]> {
    const ahora = new Date()
    const filas = await this.db
      .select({ a: anuncios, nombres: usuarios.nombres, apellidos: usuarios.apellidos })
      .from(anuncios)
      .innerJoin(usuarios, eq(usuarios.idUsuario, anuncios.idUsuario))
      .where(
        idAnuncio
          ? eq(anuncios.idAnuncio, idAnuncio)
          : and(
              eq(anuncios.idCurso, idCurso),
              or(isNull(anuncios.fechaExpiracion), gt(anuncios.fechaExpiracion, ahora)),
            ),
      )
      .orderBy(desc(anuncios.fechaPublicacion), desc(anuncios.idAnuncio))
    return filas.map(({ a, ...autor }) => ({
      idAnuncio: a.idAnuncio,
      idCurso: a.idCurso,
      titulo: a.titulo,
      contenido: a.contenido,
      autor: nombreCompleto(autor),
      imagenUrl: a.imagenUrl,
      fechaPublicacion: iso(a.fechaPublicacion),
      fechaExpiracion: isoONulo(a.fechaExpiracion),
    }))
  }

  @Get('cursos/:id/anuncios')
  async delCurso(@Param('id', IdPipe) id: number, @UsuarioActual() usr: UsuarioToken) {
    await this.nucleo.exigirAccesoCurso(usr, id)
    return this.listar(id)
  }

  @Roles('DOCENTE', 'ADMIN')
  @Post('cursos/:id/anuncios')
  async publicar(
    @Param('id', IdPipe) id: number,
    @UsuarioActual() usr: UsuarioToken,
    @Body(cuerpo(anuncioFormSchema)) d: AnuncioFormInput,
  ) {
    await this.nucleo.cursoPorId(id)
    if (!usr.roles.includes('ADMIN')) await this.nucleo.exigirDocenteDelCurso(usr.idUsuario, id)
    if (d.imagenUrl && (!IMAGEN_VALIDA.test(d.imagenUrl) || d.imagenUrl.length > MAX_IMAGEN)) {
      throw validacion('La imagen no es válida o pesa demasiado')
    }
    const [nuevo] = await this.db
      .insert(anuncios)
      .values({
        idCurso: id,
        idUsuario: usr.idUsuario,
        titulo: d.titulo,
        contenido: d.contenido,
        imagenUrl: d.imagenUrl || null,
        fechaExpiracion: d.fechaExpiracion ? aFecha(d.fechaExpiracion) : null,
      })
      .$returningId()
    const [a] = await this.listar(id, nuevo!.idAnuncio)
    return a
  }
}
