import { z } from 'zod'
import { ESTADOS_CURSO, MODALIDADES_CURSO, NIVELES_CURSO, TIPOS_LECCION, type Rol } from './enums'

export const docenteResumenSchema = z.object({
  idDocente: z.number().int(),
  idUsuario: z.number().int(),
  nombreCompleto: z.string(),
  especialidad: z.string().nullable(),
  fotoUrl: z.string().nullable(),
})
export type DocenteResumen = z.infer<typeof docenteResumenSchema>

export const cursoSchema = z.object({
  idCurso: z.number().int(),
  codigo: z.string(),
  nombre: z.string(),
  descripcion: z.string().nullable(),
  nivel: z.enum(NIVELES_CURSO),
  modalidad: z.enum(MODALIDADES_CURSO),
  duracionHoras: z.number().int(),
  capacidadMaxima: z.number().int(),
  notaAprobatoria: z.number(),
  fechaInicio: z.string(),
  fechaFin: z.string(),
  estado: z.enum(ESTADOS_CURSO),
  imagenUrl: z.string().nullable(),
  programa: z.object({ idPrograma: z.number().int(), nombre: z.string() }).nullable(),
  matriculasActivas: z.number().int(),
  /** Ya no quedan cupos. Es lo único sobre cupos que ve quien no es docente ni admin. */
  cupoLleno: z.boolean(),
  prerrequisitos: z.array(
    z.object({ idCurso: z.number().int(), codigo: z.string(), nombre: z.string() }),
  ),
  docentes: z.array(docenteResumenSchema.extend({ esResponsable: z.boolean() })),
})
export type Curso = z.infer<typeof cursoSchema>

/** Curso tal como sale en el catálogo: las cifras de cupos solo llegan a docentes y admins. */
export const cursoCatalogoSchema = cursoSchema.partial({
  capacidadMaxima: true,
  matriculasActivas: true,
})
export type CursoCatalogo = z.infer<typeof cursoCatalogoSchema>

/** Solo docentes y admins ven cuántos cupos hay; estudiantes y visitantes, no. */
export function puedeVerCupos(roles: readonly Rol[] | undefined): boolean {
  return !!roles?.some((r) => r === 'DOCENTE' || r === 'ADMIN')
}

/** Quita las cifras de cupos si quien consulta no puede verlas. */
export function cursoSegunRol(curso: Curso, roles: readonly Rol[] | undefined): CursoCatalogo {
  if (puedeVerCupos(roles)) return curso
  const { capacidadMaxima: _c, matriculasActivas: _m, ...resto } = curso
  return resto
}

export const cursoFormSchema = z
  .object({
    codigo: z
      .string()
      .trim()
      .min(3, 'Mínimo 3 caracteres')
      .max(20)
      .regex(/^[A-Z0-9-]+$/, 'Solo mayúsculas, números y guiones'),
    nombre: z.string().trim().min(3).max(150),
    descripcion: z.string().trim().max(2000).optional(),
    nivel: z.enum(NIVELES_CURSO),
    modalidad: z.enum(MODALIDADES_CURSO),
    duracionHoras: z.number().int().positive('Debe ser mayor a 0'),
    capacidadMaxima: z.number().int().positive('Debe ser mayor a 0'),
    notaAprobatoria: z.number().min(0).max(20),
    fechaInicio: z.string().min(1, 'Requerido'),
    fechaFin: z.string().min(1, 'Requerido'),
    idPrograma: z.number().int().nullable().optional(),
  })
  .refine((v) => v.fechaFin >= v.fechaInicio, {
    path: ['fechaFin'],
    message: 'La fecha de fin debe ser posterior al inicio',
  })
export type CursoFormInput = z.infer<typeof cursoFormSchema>

export const asignarDocentesSchema = z
  .object({
    docentes: z.array(z.object({ idDocente: z.number().int(), esResponsable: z.boolean() })).min(1),
  })
  .refine((v) => v.docentes.filter((d) => d.esResponsable).length === 1, {
    message: 'Debe haber exactamente un docente responsable',
  })
export type AsignarDocentesInput = z.infer<typeof asignarDocentesSchema>

// ---- Programas (módulos padre que agrupan cursos, p. ej. BIM 1 y BIM 2) ----

export const programaSchema = z.object({
  idPrograma: z.number().int(),
  nombre: z.string(),
  descripcion: z.string().nullable(),
  orden: z.number().int(),
  cursos: z.array(z.object({ idCurso: z.number().int(), codigo: z.string(), nombre: z.string() })),
})
export type Programa = z.infer<typeof programaSchema>

export const programaFormSchema = z.object({
  nombre: z.string().trim().min(3, 'Mínimo 3 caracteres').max(150),
  descripcion: z.string().trim().max(1000).optional(),
})
export type ProgramaFormInput = z.infer<typeof programaFormSchema>

// ---- Contenido ----

export const materialSchema = z.object({
  idMaterial: z.number().int(),
  idCurso: z.number().int(),
  idLeccion: z.number().int().nullable(),
  idSesion: z.number().int().nullable(),
  titulo: z.string(),
  url: z.string(),
  tipoArchivo: z.string().nullable(),
})
export type Material = z.infer<typeof materialSchema>

export const leccionSchema = z.object({
  idLeccion: z.number().int(),
  idModulo: z.number().int(),
  titulo: z.string(),
  tipo: z.enum(TIPOS_LECCION),
  contenido: z.string().nullable(),
  urlContenido: z.string().nullable(),
  duracionMinutos: z.number().int().nullable(),
  orden: z.number().int(),
})
export type Leccion = z.infer<typeof leccionSchema>

export const moduloSchema = z.object({
  idModulo: z.number().int(),
  idCurso: z.number().int(),
  titulo: z.string(),
  descripcion: z.string().nullable(),
  orden: z.number().int(),
  lecciones: z.array(leccionSchema),
})
export type Modulo = z.infer<typeof moduloSchema>

export const moduloFormSchema = z.object({
  titulo: z.string().trim().min(3).max(150),
  descripcion: z.string().trim().max(1000).optional(),
})
export type ModuloFormInput = z.infer<typeof moduloFormSchema>

export const leccionFormSchema = z
  .object({
    titulo: z.string().trim().min(3).max(150),
    tipo: z.enum(TIPOS_LECCION),
    contenido: z.string().optional(),
    urlContenido: z.string().optional(),
    duracionMinutos: z.number().int().positive().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.tipo === 'TEXTO' && !v.contenido?.trim()) {
      ctx.addIssue({ code: 'custom', path: ['contenido'], message: 'Escribe el contenido' })
    }
    if (v.tipo !== 'TEXTO' && !v.urlContenido?.trim()) {
      ctx.addIssue({ code: 'custom', path: ['urlContenido'], message: 'Ingresa la URL' })
    }
  })
export type LeccionFormInput = z.infer<typeof leccionFormSchema>

export const materialFormSchema = z.object({
  titulo: z.string().trim().min(2, 'Ingresa un título').max(150),
  url: z.url('URL no válida'),
  tipoArchivo: z.string().trim().max(10).optional(),
})
export type MaterialFormInput = z.infer<typeof materialFormSchema>

export const anuncioSchema = z.object({
  idAnuncio: z.number().int(),
  idCurso: z.number().int(),
  titulo: z.string(),
  contenido: z.string(),
  autor: z.string(),
  imagenUrl: z.string().nullable(),
  fechaPublicacion: z.string(),
  fechaExpiracion: z.string().nullable(),
})
export type Anuncio = z.infer<typeof anuncioSchema>

export const anuncioFormSchema = z.object({
  titulo: z.string().trim().min(3).max(150),
  contenido: z.string().trim().min(3).max(5000),
  fechaExpiracion: z.string().optional(),
  /** URL de la imagen subida (S3/R2). En el API simulado, una data URL reducida. */
  imagenUrl: z.string().optional(),
})
export type AnuncioFormInput = z.infer<typeof anuncioFormSchema>
