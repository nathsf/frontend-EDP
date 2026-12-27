import { describe, expect, it } from 'vitest'
import {
  type Cuota,
  type Pago,
  armarCronograma,
  hoyEnLima,
  planAlMatricular,
  planificarCuotas,
  registrarPagoSchema,
  revisarPagoSchema,
  sumarMeses,
} from './index'

const HOY = '2027-03-10'
const pago = (idPago: number, estado: Pago['estado'], fechaPago: string): Pago => ({
  idPago,
  idCuota: 1,
  monto: 100,
  medio: 'YAPE',
  numeroOperacion: String(idPago),
  fechaPago,
  estado,
  observacion: null,
  tieneComprobante: false,
  fechaRegistro: `${fechaPago}T15:00:00.000Z`,
})
const cuota = (numero: number, fechaVencimiento: string, ...pagos: Pago[]) => ({
  idCuota: numero + 1,
  numero,
  monto: 100,
  fechaVencimiento,
  pagos,
})
const armar = (
  cuotas: Omit<Cuota, 'estado' | 'diasAtraso'>[],
  estado: 'VIGENTE' | 'ANULADO' = 'VIGENTE',
) =>
  armarCronograma(
    {
      idCronograma: 1,
      concepto: { tipo: 'PROGRAMA', id: 1, nombre: 'BIM' },
      idEstudiante: 1,
      estudiante: 'Ana',
      cursosDeshabilitados: false,
      fechaCreacion: '2027-01-01T00:00:00.000Z',
      estado,
    },
    cuotas,
    HOY,
  )

describe('planificarCuotas', () => {
  it('pone la matrícula primero y reparte el precio sin perder céntimos', () => {
    const c = planificarCuotas(
      { montoMatricula: 50, precio: 100, numeroCuotas: 3, frecuencia: 'MENSUAL' },
      '2027-01-31',
    )
    expect(c).toEqual([
      { numero: 0, monto: 50, fechaVencimiento: '2027-01-31' },
      { numero: 1, monto: 33.33, fechaVencimiento: '2027-02-28' },
      { numero: 2, monto: 33.33, fechaVencimiento: '2027-03-31' },
      { numero: 3, monto: 33.34, fechaVencimiento: '2027-04-30' },
    ])
  })
  it('sin matrícula empieza en la cuota 1', () => {
    const c = planificarCuotas(
      { montoMatricula: 0, precio: 90, numeroCuotas: 1, frecuencia: 'MENSUAL' },
      '2027-01-05',
    )
    expect(c).toEqual([{ numero: 1, monto: 90, fechaVencimiento: '2027-01-05' }])
  })
  it('cada 15 días suma días, no meses', () => {
    const c = planificarCuotas(
      { montoMatricula: 0, precio: 90, numeroCuotas: 3, frecuencia: 'QUINCENAL' },
      '2026-12-20',
    )
    expect(c.map((q) => q.fechaVencimiento)).toEqual(['2026-12-20', '2027-01-04', '2027-01-19'])
  })
  it('cruza el año', () => {
    expect(sumarMeses('2026-12-31', 2)).toBe('2027-02-28')
  })
})

describe('planAlMatricular', () => {
  const programa = { tipo: 'PROGRAMA' as const, id: 1 }
  const curso = { tipo: 'CURSO' as const, id: 2 }
  const de = { idCurso: 2, idPrograma: 1 }
  it('prefiere el plan del curso y si no usa el del programa', () => {
    expect(planAlMatricular(de, [programa, curso], [])).toEqual(curso)
    expect(planAlMatricular(de, [programa], [])).toEqual(programa)
    expect(planAlMatricular({ ...de, idPrograma: null }, [programa], [])).toBeUndefined()
  })
  it('no cobra a quien ya paga el curso o su programa', () => {
    expect(planAlMatricular(de, [programa, curso], [programa])).toBeUndefined()
    expect(planAlMatricular(de, [programa, curso], [curso])).toBeUndefined()
    // Mismo número, otro tipo: no es lo mismo.
    expect(planAlMatricular(de, [curso], [{ tipo: 'CURSO', id: 1 }])).toEqual(curso)
  })
})

describe('armarCronograma', () => {
  it('está al día si vence hoy y atrasado desde el día siguiente', () => {
    expect(armar([cuota(1, HOY)])).toMatchObject({ situacion: 'AL_DIA', atrasado: 0, saldo: 100 })
    const r = armar([cuota(1, '2027-03-09')])
    expect(r).toMatchObject({ situacion: 'ATRASADO', atrasado: 100, diasAtraso: 1 })
    expect(r.cuotas[0]).toMatchObject({ estado: 'VENCIDA', diasAtraso: 1 })
  })
  it('un pago en revisión no atrasa ni completa', () => {
    const r = armar([cuota(1, '2027-03-01', pago(1, 'POR_VERIFICAR', '2027-03-01'))])
    expect(r).toMatchObject({ situacion: 'AL_DIA', pagado: 0, saldo: 100, atrasado: 0 })
    expect(r.cuotas[0]!.estado).toBe('EN_REVISION')
  })
  it('un pago rechazado deja la cuota como estaba', () => {
    const r = armar([cuota(1, '2027-03-01', pago(1, 'RECHAZADO', '2027-03-01'))])
    expect(r.cuotas[0]!.estado).toBe('VENCIDA')
  })
  it('queda completo con todo verificado y recuerda el atraso del pago', () => {
    const r = armar([
      cuota(0, '2027-01-01', pago(1, 'VERIFICADO', '2027-01-01')),
      cuota(
        1,
        '2027-02-01',
        pago(3, 'VERIFICADO', '2027-02-05'),
        pago(2, 'RECHAZADO', '2027-02-01'),
      ),
    ])
    expect(r).toMatchObject({
      situacion: 'COMPLETO',
      pagado: 200,
      saldo: 0,
      cuotasPagadas: 2,
      proximoVencimiento: null,
    })
    expect(r.cuotas.map((c) => c.diasAtraso)).toEqual([0, 4])
  })
  it('anulado manda sobre lo demás', () => {
    expect(armar([cuota(1, '2027-01-01')], 'ANULADO').situacion).toBe('ANULADO')
  })
})

describe('formularios de pago', () => {
  const base = { medio: 'YAPE', numeroOperacion: '123', fechaPago: hoyEnLima() }
  it('exige número de operación salvo en efectivo', () => {
    expect(registrarPagoSchema.safeParse(base).success).toBe(true)
    expect(registrarPagoSchema.safeParse({ ...base, numeroOperacion: ' ' }).success).toBe(false)
    expect(
      registrarPagoSchema.safeParse({ medio: 'EFECTIVO', fechaPago: base.fechaPago }).success,
    ).toBe(true)
  })
  it('rechaza fechas futuras y comprobantes que no son imagen', () => {
    const manana = hoyEnLima(new Date(Date.now() + 86_400_000))
    expect(registrarPagoSchema.safeParse({ ...base, fechaPago: manana }).success).toBe(false)
    expect(
      registrarPagoSchema.safeParse({ ...base, comprobanteUrl: 'data:text/html;base64,AA' })
        .success,
    ).toBe(false)
  })
  it('rechazar un pago exige el motivo', () => {
    expect(revisarPagoSchema.safeParse({ aprobado: false }).success).toBe(false)
    expect(revisarPagoSchema.safeParse({ aprobado: true }).success).toBe(true)
  })
})
