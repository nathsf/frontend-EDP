import { Body, Controller, Get, Inject, Param, Patch, Post, Query } from '@nestjs/common'
import {
  crearUsuarioSchema,
  ESTADOS_USUARIO,
  ROLES,
  type CrearUsuarioInput,
  type EstadoUsuario,
  type Rol,
} from '@escuela/shared'
import * as argon2 from 'argon2'
import { and, count, eq, exists, like, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { Roles, UsuarioActual, type UsuarioToken } from '../../common/decoradores'
import { duplicado, reglaNegocio } from '../../common/errores'
import { IdPipe } from '../../common/id.pipe'
import { cuerpo } from '../../common/zod.pipe'
import { DB, type Db } from '../../database/conexion'
import {
  certificados,
  cursos,
  docentes,
  estudiantes,
  matriculas,
  usuarioRoles,
  usuarios,
} from '../../database/schema'
import { DocumentosService } from '../../nucleo/documentos.service'
import { nombreCompleto, NucleoService } from '../../nucleo/nucleo.service'
import { VerificacionesService } from '../../nucleo/verificaciones.service'

const buscarEn = (q: string) =>
  or(
    like(sql`CONCAT(${usuarios.nombres}, ' ', ${usuarios.apellidos})`, `%${q}%`),
    like(usuarios.correo, `%${q}%`),
    like(usuarios.numeroDocumento, `%${q}%`),
  )

@Controller()
@Roles('ADMIN')
export class UsuariosController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly nucleo: NucleoService,
    private readonly documentos: DocumentosService,
    private readonly verificaciones: VerificacionesService,
  ) {}

  @Get('usuarios')
  listar(@Query('buscar') buscar?: string, @Query('rol') rol?: string) {
    const q = buscar?.trim()
    const conRol = (ROLES as readonly string[]).includes(rol ?? '')
      ? exists(
          this.db
            .select({ x: sql`1` })
            .from(usuarioRoles)
            .where(
              and(eq(usuarioRoles.idUsuario, usuarios.idUsuario), eq(usuarioRoles.rol, rol as Rol)),
            ),
        )
      : undefined
    return this.nucleo.usuariosPublicos(and(conRol, q ? buscarEn(q) : undefined))
  }

  /** El admin crea la cuenta con su rol y el perfil de ese rol, en una transacción. */
  @Post('usuarios')
  async crear(@Body(cuerpo(crearUsuarioSchema)) d: CrearUsuarioInput) {
    const correo = d.correo.trim().toLowerCase()
    const idUsuario = await this.db.transaction(async (tx) => {
      const [existe] = await tx
        .select({ id: usuarios.idUsuario })
        .from(usuarios)
        .where(eq(usuarios.correo, correo))
      if (existe) throw duplicado('Ya existe una cuenta con ese correo')
      await this.documentos.validar(d.idTipoDocumento, d.numeroDocumento, undefined, tx)
      const [nuevo] = await tx
        .insert(usuarios)
        .values({
          nombres: d.nombres,
          apellidos: d.apellidos,
          correo,
          passwordHash: await argon2.hash(d.password),
          idTipoDocumento: d.idTipoDocumento ?? null,
          numeroDocumento: d.numeroDocumento || null,
          razonSocial: d.razonSocial || null,
          fotoUrl: d.fotoUrl || null,
        })
        .$returningId()
      const id = nuevo!.idUsuario
      await tx.insert(usuarioRoles).values({ idUsuario: id, rol: d.rol })
      if (d.rol === 'DOCENTE') {
        await tx.insert(docentes).values({ idUsuario: id, especialidad: d.especialidad || null })
      }
      if (d.rol === 'ESTUDIANTE') await tx.insert(estudiantes).values({ idUsuario: id })
      return id
    })
    return this.nucleo.usuarioPublico(idUsuario)
  }

  @Patch('usuarios/:id/estado')
  async cambiarEstado(
    @Param('id', IdPipe) id: number,
    @UsuarioActual() yo: UsuarioToken,
    @Body(cuerpo(z.object({ estado: z.enum(ESTADOS_USUARIO) }))) d: { estado: EstadoUsuario },
  ) {
    await this.nucleo.usuarioPublico(id)
    if (id === yo.idUsuario) {
      throw reglaNegocio('No puedes cambiar el estado de tu propia cuenta')
    }
    await this.db.update(usuarios).set({ estado: d.estado }).where(eq(usuarios.idUsuario, id))
    return this.nucleo.usuarioPublico(id)
  }

  /** Estudiantes activos, para matricularlos desde el panel del admin. */
  @Get('estudiantes')
  async estudiantes(@Query('buscar') buscar?: string) {
    const q = buscar?.trim()
    const filas = await this.db
      .select({
        idEstudiante: estudiantes.idEstudiante,
        nombres: usuarios.nombres,
        apellidos: usuarios.apellidos,
        correo: usuarios.correo,
        numeroDocumento: usuarios.numeroDocumento,
      })
      .from(estudiantes)
      .innerJoin(usuarios, eq(usuarios.idUsuario, estudiantes.idUsuario))
      .where(and(eq(usuarios.estado, 'ACTIVO'), q ? buscarEn(q) : undefined))
      .orderBy(estudiantes.idEstudiante)
    return filas.map((f) => ({
      idEstudiante: f.idEstudiante,
      nombreCompleto: nombreCompleto(f),
      correo: f.correo,
      numeroDocumento: f.numeroDocumento,
    }))
  }

  @Get('docentes')
  docentes() {
    return this.nucleo.docentesResumen()
  }

  /** Envía un código de 6 dígitos al correo del admin (vence en 10 minutos). */
  @Post('verificaciones')
  verificacion(
    @UsuarioActual() yo: UsuarioToken,
    @Body(cuerpo(z.object({ accion: z.string().max(50).default('') }))) d: { accion: string },
  ) {
    return this.verificaciones.enviar(yo.idUsuario, d.accion)
  }

  @Get('admin/resumen')
  async resumen() {
    const contar = async (consulta: Promise<{ n: number }[]>) => (await consulta)[0]?.n ?? 0
    const db = this.db
    const [
      totalUsuarios,
      totalEstudiantes,
      totalDocentes,
      cursosPublicados,
      cursosBorrador,
      matriculasActivas,
      certificadosEmitidos,
      aprobados,
      desaprobados,
      porCurso,
    ] = await Promise.all([
      contar(db.select({ n: count() }).from(usuarios)),
      contar(db.select({ n: count() }).from(estudiantes)),
      contar(db.select({ n: count() }).from(docentes)),
      contar(
        db
          .select({ n: count() })
          .from(cursos)
          .where(or(eq(cursos.estado, 'PUBLICADO'), eq(cursos.estado, 'EN_CURSO'))),
      ),
      contar(db.select({ n: count() }).from(cursos).where(eq(cursos.estado, 'BORRADOR'))),
      contar(db.select({ n: count() }).from(matriculas).where(eq(matriculas.estado, 'ACTIVA'))),
      contar(
        db.select({ n: count() }).from(certificados).where(eq(certificados.estado, 'EMITIDO')),
      ),
      contar(
        db.select({ n: count() }).from(matriculas).where(eq(matriculas.resultado, 'APROBADO')),
      ),
      contar(
        db.select({ n: count() }).from(matriculas).where(eq(matriculas.resultado, 'DESAPROBADO')),
      ),
      db
        .select({
          codigo: cursos.codigo,
          nombre: cursos.nombre,
          estado: cursos.estado,
          matriculas: count(matriculas.idMatricula),
          capacidad: cursos.capacidadMaxima,
        })
        .from(cursos)
        .leftJoin(matriculas, eq(matriculas.idCurso, cursos.idCurso))
        .groupBy(cursos.idCurso)
        .orderBy(cursos.idCurso),
    ])
    return {
      usuarios: totalUsuarios,
      estudiantes: totalEstudiantes,
      docentes: totalDocentes,
      cursosPublicados,
      cursosBorrador,
      matriculasActivas,
      certificadosEmitidos,
      aprobados,
      desaprobados,
      porCurso,
    }
  }
}
