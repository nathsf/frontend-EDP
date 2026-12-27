import { z } from 'zod'
import {
  CONCEPTOS_PAGO,
  ESTADOS_CRONOGRAMA,
  ESTADOS_CUOTA,
  ESTADOS_PAGO,
  FRECUENCIAS_PAGO,
  MEDIOS_PAGO,
  SITUACIONES_CRONOGRAMA,
  type EstadoCronograma,
  type EstadoCuota,
  type SituacionCronograma,
} from './enums'

/**
 * Cronograma de pagos de un programa completo o de un curso suelto. El administrador define el plan
 * (matrícula, precio, número de cuotas y frecuencia) y el cronograma se genera solo al matricular
 * al estudiante; a quien ya estaba matriculado se lo genera el administrador.
 * Los montos quedan congelados al generarlo: cambiar el plan no altera los ya creados.
 *
 * El estado de una cuota se calcula con sus pagos y la fecha de hoy en Lima, así una
 * cuota pasa a VENCIDA sola, sin un proceso que la actualice.
 */

const fechaSchema = z.iso.date('Fecha no válida')
const montoSchema = z
  .number('Ingresa un monto')
  .max(99_999.99, 'Monto demasiado alto')
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'Máximo 2 decimales')

// ---- Qué se cobra: un programa o un curso ----

export const conceptoPagoSchema = z.object({
  tipo: z.enum(CONCEPTOS_PAGO),
  /** idPrograma o idCurso, según el tipo. */
  id: z.number().int(),
})
export type ConceptoPago = z.infer<typeof conceptoPagoSchema>

/** En la base cada plan y cronograma guarda uno solo de los dos ids. */
export const conceptoDe = (fila: {
  idPrograma?: number | null
  idCurso?: number | null
}): ConceptoPago =>
  fila.idCurso ? { tipo: 'CURSO', id: fila.idCurso } : { tipo: 'PROGRAMA', id: fila.idPrograma! }

export const mismoConcepto = (a: ConceptoPago, b: ConceptoPago) =>
  a.tipo === b.tipo && a.id === b.id

// ---- Plan de pagos ----

export const planPagoSchema = conceptoPagoSchema.extend({
  montoMatricula: z.number(),
  precio: z.number(),
  numeroCuotas: z.number().int(),
  frecuencia: z.enum(FRECUENCIAS_PAGO),
})
export type PlanPago = z.infer<typeof planPagoSchema>

/** Plan con el que se le cobrará al estudiante si se matricula; null si no se genera ninguno. */
export interface CobroMatricula {
  plan: (PlanPago & { nombre: string }) | null
}

/**
 * Qué se cobra al matricularse en un curso: el plan del curso si lo tiene; si no, el de su
 * programa. Nada si ya paga cualquiera de los dos.
 */
export function planAlMatricular<P extends ConceptoPago>(
  curso: { idCurso: number; idPrograma: number | null },
  planes: P[],
  vigentes: ConceptoPago[],
): P | undefined {
  const conceptos: ConceptoPago[] = [{ tipo: 'CURSO', id: curso.idCurso }]
  if (curso.idPrograma) conceptos.push({ tipo: 'PROGRAMA', id: curso.idPrograma })
  if (vigentes.some((v) => conceptos.some((c) => mismoConcepto(c, v)))) return undefined
  return conceptos.map((c) => planes.find((p) => mismoConcepto(p, c))).find((p) => p)
}

export const planPagoFormSchema = z
  .object({
    /** 0 = no se cobra matrícula aparte. */
    montoMatricula: montoSchema.min(0, 'No puede ser negativo'),
    /** Precio del programa o curso sin la matrícula; se reparte entre las cuotas. */
    precio: montoSchema.positive('Debe ser mayor a 0'),
    numeroCuotas: z.number('Ingresa un número').int('Sin decimales').min(1, 'Mínimo 1').max(36),
    frecuencia: z.enum(FRECUENCIAS_PAGO, 'Elige cada cuánto se paga'),
  })
  .refine((v) => v.precio * 100 >= v.numeroCuotas, {
    path: ['precio'],
    message: 'El precio no alcanza para esa cantidad de cuotas',
  })
export type PlanPagoFormInput = z.infer<typeof planPagoFormSchema>

export const generarCronogramasSchema = z.object({
  idsEstudiantes: z
    .array(z.number().int().positive())
    .min(1, 'Elige al menos un estudiante')
    .max(200),
  primerVencimiento: fechaSchema,
})
export type GenerarCronogramasInput = z.infer<typeof generarCronogramasSchema>

// ---- Pagos y cuotas ----

export const pagoSchema = z.object({
  idPago: z.number().int(),
  idCuota: z.number().int(),
  monto: z.number(),
  medio: z.enum(MEDIOS_PAGO),
  numeroOperacion: z.string().nullable(),
  /** Día en que se hizo el pago (AAAA-MM-DD). */
  fechaPago: z.string(),
  estado: z.enum(ESTADOS_PAGO),
  /** Motivo del rechazo o de la anulación. */
  observacion: z.string().nullable(),
  /** La imagen se pide aparte (GET /pagos/:id/comprobante): pesa mucho para los listados. */
  tieneComprobante: z.boolean(),
  fechaRegistro: z.string(),
})
export type Pago = z.infer<typeof pagoSchema>

export const cuotaSchema = z.object({
  idCuota: z.number().int(),
  /** 0 es la matrícula. */
  numero: z.number().int(),
  monto: z.number(),
  fechaVencimiento: z.string(),
  estado: z.enum(ESTADOS_CUOTA),
  /** Días de atraso: hasta hoy si se debe, o hasta el día del pago si ya se pagó. */
  diasAtraso: z.number().int(),
  /** Del más reciente al más antiguo; incluye los rechazados. */
  pagos: z.array(pagoSchema),
})
export type Cuota = z.infer<typeof cuotaSchema>

export const cronogramaSchema = z.object({
  idCronograma: z.number().int(),
  concepto: conceptoPagoSchema.extend({ nombre: z.string() }),
  idEstudiante: z.number().int(),
  estudiante: z.string(),
  estado: z.enum(ESTADOS_CRONOGRAMA),
  situacion: z.enum(SITUACIONES_CRONOGRAMA),
  /** Lo activa y desactiva el administrador a mano; nunca cambia solo por un atraso. */
  cursosDeshabilitados: z.boolean(),
  fechaCreacion: z.string(),
  total: z.number(),
  pagado: z.number(),
  /** Lo que falta pagar, incluido lo atrasado y lo que está en revisión. */
  saldo: z.number(),
  atrasado: z.number(),
  /** Días de atraso de la cuota vencida más antigua; 0 si no debe nada vencido. */
  diasAtraso: z.number().int(),
  cuotasPagadas: z.number().int(),
  proximoVencimiento: z.string().nullable(),
  cuotas: z.array(cuotaSchema),
})
export type Cronograma = z.infer<typeof cronogramaSchema>

/** Medios que dejan un número de operación con el que el administrador ubica el pago. */
export const exigeOperacion = (medio: string) => medio !== 'EFECTIVO'

/** Imagen: URL https o, mientras no haya subida a S3/R2, una data URL de imagen reducida. */
const COMPROBANTE_VALIDO = /^(https:\/\/|data:image\/(png|jpe?g|webp);base64,)/i

export const registrarPagoSchema = z
  .object({
    medio: z.enum(MEDIOS_PAGO),
    numeroOperacion: z.string().trim().max(40, 'Máximo 40 caracteres').optional(),
    fechaPago: fechaSchema.refine((f) => f <= hoyEnLima(), 'La fecha no puede ser futura'),
    comprobanteUrl: z
      .string()
      .regex(COMPROBANTE_VALIDO, 'La imagen no es válida')
      .max(2_000_000, 'La imagen pesa demasiado')
      .optional(),
  })
  .refine((v) => !exigeOperacion(v.medio) || !!v.numeroOperacion, {
    path: ['numeroOperacion'],
    message: 'Ingresa el número de operación',
  })
export type RegistrarPagoInput = z.infer<typeof registrarPagoSchema>

export const revisarPagoSchema = z
  .object({
    aprobado: z.boolean(),
    observacion: z.string().trim().max(300, 'Máximo 300 caracteres').optional(),
  })
  .refine((v) => v.aprobado || !!v.observacion, {
    path: ['observacion'],
    message: 'Explica el motivo para que el estudiante lo corrija',
  })
export type RevisarPagoInput = z.infer<typeof revisarPagoSchema>

export const reprogramarCuotaSchema = z.object({ fechaVencimiento: fechaSchema })
export type ReprogramarCuotaInput = z.infer<typeof reprogramarCuotaSchema>

export const accesoCursosSchema = z.object({ cursosDeshabilitados: z.boolean() })
export type AccesoCursosInput = z.infer<typeof accesoCursosSchema>

/** Plazo que se le avisa al estudiante atrasado antes de deshabilitar sus cursos. */
export const DIAS_PLAZO_ATRASO = 2

// ---- Cálculos que comparten el API, el API simulado y la vista previa ----

/** Día actual en Lima (UTC-5 todo el año) como AAAA-MM-DD. */
export function hoyEnLima(ahora: Date = new Date()): string {
  return new Date(ahora.getTime() - 5 * 3_600_000).toISOString().slice(0, 10)
}

/** Suma meses y conserva el día; si el mes no lo tiene, usa el último (31 ene → 28 feb → 31 mar). */
export function sumarMeses(fecha: string, meses: number): string {
  const [y, m, d] = fecha.split('-').map(Number) as [number, number, number]
  const ultimo = new Date(Date.UTC(y, m + meses, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + meses, Math.min(d, ultimo))).toISOString().slice(0, 10)
}

const sumarDias = (fecha: string, dias: number) =>
  new Date(Date.parse(fecha) + dias * 86_400_000).toISOString().slice(0, 10)

const diasEntre = (desde: string, hasta: string) =>
  Math.round((Date.parse(hasta) - Date.parse(desde)) / 86_400_000)

const enCentimos = (monto: number) => Math.round(monto * 100)
const sumar = (montos: number[]) => montos.reduce((s, m) => s + enCentimos(m), 0) / 100

export interface CuotaPlanificada {
  numero: number
  monto: number
  fechaVencimiento: string
}

/**
 * Reparte el plan en vencimientos cada 15 días o cada mes desde `primerVencimiento`: primero la
 * matrícula (si se cobra) y un periodo después la cuota 1. La última cuota absorbe el redondeo.
 */
export function planificarCuotas(
  plan: Pick<PlanPago, 'montoMatricula' | 'precio' | 'numeroCuotas' | 'frecuencia'>,
  primerVencimiento: string,
): CuotaPlanificada[] {
  const precio = enCentimos(plan.precio)
  const base = Math.floor(precio / plan.numeroCuotas)
  const montos = Array.from({ length: plan.numeroCuotas }, (_, i) => ({
    numero: i + 1,
    centimos: i + 1 < plan.numeroCuotas ? base : precio - base * (plan.numeroCuotas - 1),
  }))
  if (plan.montoMatricula > 0) {
    montos.unshift({ numero: 0, centimos: enCentimos(plan.montoMatricula) })
  }
  return montos.map((c, i) => ({
    numero: c.numero,
    monto: c.centimos / 100,
    fechaVencimiento:
      plan.frecuencia === 'QUINCENAL'
        ? sumarDias(primerVencimiento, 15 * i)
        : sumarMeses(primerVencimiento, i),
  }))
}

/** Una cuota con comprobante en revisión no cuenta como atrasada: el alumno ya cumplió su parte. */
export function evaluarCuota(
  cuota: { fechaVencimiento: string; pagos: Pick<Pago, 'estado' | 'fechaPago'>[] },
  hoy: string,
): { estado: EstadoCuota; diasAtraso: number } {
  const atraso = (hasta: string) => Math.max(0, diasEntre(cuota.fechaVencimiento, hasta))
  const verificado = cuota.pagos.find((p) => p.estado === 'VERIFICADO')
  if (verificado) return { estado: 'PAGADA', diasAtraso: atraso(verificado.fechaPago) }
  const enRevision = cuota.pagos.find((p) => p.estado === 'POR_VERIFICAR')
  if (enRevision) return { estado: 'EN_REVISION', diasAtraso: atraso(enRevision.fechaPago) }
  const diasAtraso = atraso(hoy)
  return { estado: diasAtraso > 0 ? 'VENCIDA' : 'PENDIENTE', diasAtraso }
}

/** Completa el cronograma con el estado de cada cuota y los totales. */
export function armarCronograma(
  base: Pick<
    Cronograma,
    | 'idCronograma'
    | 'concepto'
    | 'idEstudiante'
    | 'estudiante'
    | 'fechaCreacion'
    | 'cursosDeshabilitados'
  > & { estado: EstadoCronograma },
  cuotas: Omit<Cuota, 'estado' | 'diasAtraso'>[],
  hoy: string = hoyEnLima(),
): Cronograma {
  const evaluadas = [...cuotas]
    .sort((a, b) => a.numero - b.numero)
    .map((c) => ({
      ...c,
      pagos: [...c.pagos].sort((a, b) => b.idPago - a.idPago),
      ...evaluarCuota(c, hoy),
    }))
  const montos = (...estados: EstadoCuota[]) =>
    sumar(evaluadas.filter((c) => estados.includes(c.estado)).map((c) => c.monto))
  const atrasado = montos('VENCIDA')
  const saldo = montos('PENDIENTE', 'VENCIDA', 'EN_REVISION')
  const porPagar = evaluadas
    .filter((c) => c.estado === 'PENDIENTE' || c.estado === 'VENCIDA')
    .map((c) => c.fechaVencimiento)
    .sort()
  let situacion: SituacionCronograma = 'AL_DIA'
  if (base.estado === 'ANULADO') situacion = 'ANULADO'
  else if (saldo === 0) situacion = 'COMPLETO'
  else if (atrasado > 0) situacion = 'ATRASADO'
  return {
    ...base,
    situacion,
    total: sumar(evaluadas.map((c) => c.monto)),
    pagado: montos('PAGADA'),
    saldo,
    atrasado,
    diasAtraso: Math.max(
      0,
      ...evaluadas.filter((c) => c.estado === 'VENCIDA').map((c) => c.diasAtraso),
    ),
    cuotasPagadas: evaluadas.filter((c) => c.estado === 'PAGADA').length,
    proximoVencimiento: porPagar[0] ?? null,
    cuotas: evaluadas,
  }
}

export const nombreCuota = (numero: number) => (numero === 0 ? 'Matrícula' : `Cuota ${numero}`)
