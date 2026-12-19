import { z } from 'zod'
import { ESTADOS_USUARIO, ROLES } from './enums'

export const tipoDocumentoSchema = z.object({
  idTipoDocumento: z.number().int(),
  codigo: z.string(), // DNI, CE, PAS, PTP
  nombre: z.string(),
  longitudMaxima: z.number().int(),
  /** El admin puede inhabilitar un tipo: deja de ofrecerse en formularios. */
  activo: z.boolean(),
})
export type TipoDocumento = z.infer<typeof tipoDocumentoSchema>

export const usuarioSchema = z.object({
  idUsuario: z.number().int(),
  nombres: z.string(),
  apellidos: z.string(),
  correo: z.email(),
  telefono: z.string().nullable(),
  idTipoDocumento: z.number().int().nullable(),
  numeroDocumento: z.string().nullable(),
  /** Solo para cuentas registradas con RUC (validado en SUNAT). */
  razonSocial: z.string().nullable(),
  fotoUrl: z.string().nullable(),
  estado: z.enum(ESTADOS_USUARIO),
  roles: z.array(z.enum(ROLES)),
  ultimoAcceso: z.string().nullable(),
})
export type Usuario = z.infer<typeof usuarioSchema>

const password = z
  .string()
  .min(8, 'Mínimo 8 caracteres')
  .regex(/[A-Za-z]/, 'Debe tener al menos una letra')
  .regex(/\d/, 'Debe tener al menos un número')

/**
 * Tipo y número de documento van juntos (CHECK chk_usuario_documento).
 * La longitud exacta se valida contra tipos_documento.longitud_maxima.
 */
/** Toda cuenta lleva tipo y número de documento (DNI por defecto en los formularios). */
const tipoDocumentoObligatorio = z.number({ error: 'Elige el tipo de documento' }).int()
const numeroDocumentoObligatorio = z
  .string({ error: 'Ingresa el número de documento' })
  .trim()
  .min(1, 'Ingresa el número de documento')
  .max(20)

const documentoRefinement = <
  T extends { idTipoDocumento?: number | null; numeroDocumento?: string | null },
>(
  v: T,
  ctx: z.RefinementCtx,
) => {
  const tieneTipo = v.idTipoDocumento != null
  const tieneNumero = !!v.numeroDocumento?.trim()
  if (tieneTipo !== tieneNumero) {
    ctx.addIssue({
      code: 'custom',
      path: [tieneTipo ? 'numeroDocumento' : 'idTipoDocumento'],
      message: 'El tipo y el número de documento van juntos',
    })
  }
}

export const loginSchema = z.object({
  correo: z.email('Correo no válido'),
  password: z.string().min(1, 'Ingresa tu contraseña'),
})
export type LoginInput = z.infer<typeof loginSchema>

const registroBase = z.object({
  nombres: z.string().trim().min(2, 'Ingresa tus nombres').max(100),
  apellidos: z.string().trim().min(2, 'Ingresa tus apellidos').max(100),
  correo: z.email('Correo no válido'),
  telefono: z.string().trim().max(20).optional(),
  idTipoDocumento: tipoDocumentoObligatorio,
  numeroDocumento: numeroDocumentoObligatorio,
  razonSocial: z.string().trim().max(200).optional(),
  password,
})

export const registroSchema = registroBase
  .extend({ confirmarPassword: z.string() })
  .superRefine((v, ctx) => {
    documentoRefinement(v, ctx)
    if (v.password !== v.confirmarPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirmarPassword'],
        message: 'Las contraseñas no coinciden',
      })
    }
  })
export type RegistroInput = z.infer<typeof registroSchema>

/** Lo que recibe el API en POST /auth/registro (el frontend no envía confirmarPassword). */
export const registroApiSchema = registroBase.superRefine(documentoRefinement)
export type RegistroApiInput = z.infer<typeof registroApiSchema>

/** POST /auth/restablecer: token recibido por correo y nueva contraseña. */
export const restablecerSchema = z.object({ token: z.string().min(20), password })
export type RestablecerInput = z.infer<typeof restablecerSchema>

/** POST /auth/cambiar-password: el usuario conectado cambia su contraseña confirmando la actual. */
export const cambiarPasswordApiSchema = z
  .object({
    passwordActual: z.string().min(1, 'Ingresa tu contraseña actual'),
    password,
  })
  .refine((v) => v.password !== v.passwordActual, {
    path: ['password'],
    message: 'La nueva contraseña debe ser distinta de la actual',
  })
export type CambiarPasswordApiInput = z.infer<typeof cambiarPasswordApiSchema>

export const cambiarPasswordSchema = z
  .object({
    passwordActual: z.string().min(1, 'Ingresa tu contraseña actual'),
    password,
    confirmarPassword: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.password === v.passwordActual) {
      ctx.addIssue({
        code: 'custom',
        path: ['password'],
        message: 'La nueva contraseña debe ser distinta de la actual',
      })
    }
    if (v.password !== v.confirmarPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirmarPassword'],
        message: 'Las contraseñas no coinciden',
      })
    }
  })
export type CambiarPasswordInput = z.infer<typeof cambiarPasswordSchema>

export const recuperarSchema = z.object({ correo: z.email('Correo no válido') })
export type RecuperarInput = z.infer<typeof recuperarSchema>

export const perfilSchema = z
  .object({
    nombres: z.string().trim().min(2).max(100),
    apellidos: z.string().trim().min(2).max(100),
    telefono: z.string().trim().max(20).nullable().optional(),
    idTipoDocumento: tipoDocumentoObligatorio,
    numeroDocumento: numeroDocumentoObligatorio,
    razonSocial: z.string().trim().max(200).nullable().optional(),
  })
  .superRefine(documentoRefinement)
export type PerfilInput = z.infer<typeof perfilSchema>

export const crearUsuarioSchema = z
  .object({
    nombres: z.string().trim().min(2).max(100),
    apellidos: z.string().trim().min(2).max(100),
    correo: z.email('Correo no válido'),
    rol: z.enum(ROLES),
    idTipoDocumento: tipoDocumentoObligatorio,
    numeroDocumento: numeroDocumentoObligatorio,
    razonSocial: z.string().trim().max(200).optional(),
    especialidad: z.string().trim().max(150).optional(),
    fotoUrl: z.union([z.url('URL no válida'), z.literal('')]).optional(),
    password,
  })
  .superRefine(documentoRefinement)
export type CrearUsuarioInput = z.infer<typeof crearUsuarioSchema>

export const sesionAuthSchema = z.object({
  accessToken: z.string(),
  usuario: usuarioSchema,
})
export type SesionAuth = z.infer<typeof sesionAuthSchema>

/** Respuesta de la consulta de identidad (RENIEC para DNI, SUNAT para RUC). */
export const consultaDocumentoSchema = z.object({
  fuente: z.enum(['RENIEC', 'SUNAT']),
  numero: z.string(),
  nombres: z.string().nullable(),
  apellidos: z.string().nullable(),
  razonSocial: z.string().nullable(),
  estado: z.string().nullable(), // SUNAT: ACTIVO, BAJA DE OFICIO…
  condicion: z.string().nullable(), // SUNAT: HABIDO, NO HABIDO
})
export type ConsultaDocumento = z.infer<typeof consultaDocumentoSchema>
