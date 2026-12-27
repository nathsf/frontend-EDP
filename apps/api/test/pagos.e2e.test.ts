/** Cronograma de pagos de programas y cursos contra MySQL real (necesita DATABASE_URL_PRUEBAS). */
import type { INestApplication } from '@nestjs/common'
import {
  type ConceptoPago,
  type Cronograma,
  hoyEnLima,
  mismoConcepto,
  sumarMeses,
} from '@escuela/shared'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { crearAplicacion } from '../src/aplicacion'
import { leerEntorno } from '../src/config/entorno'
import { migrar, reiniciarBase } from '../src/database/migrar'
import { sembrar } from '../src/database/semilla'

const URL_PRUEBAS = process.env.DATABASE_URL_PRUEBAS
const HOY = hoyEnLima()

describe.skipIf(!URL_PRUEBAS)('pagos de programas y cursos (MySQL)', () => {
  let app: INestApplication
  const tokens: Record<string, string> = {}
  const api = (metodo: 'get' | 'post' | 'put' | 'patch' | 'delete', ruta: string, quien: string) =>
    request(app.getHttpServer())
      [metodo](`/api/v1${ruta}`)
      .set('Authorization', `Bearer ${tokens[quien]}`)
  const cronogramaDe = async (
    idEstudiante: number,
    id: number,
    tipo: ConceptoPago['tipo'] = 'PROGRAMA',
  ): Promise<Cronograma> => {
    const r = await api('get', '/cronogramas', 'admin')
    return (r.body as Cronograma[]).find(
      (c) =>
        c.idEstudiante === idEstudiante &&
        mismoConcepto(c.concepto, { tipo, id }) &&
        c.estado === 'VIGENTE',
    )!
  }

  beforeAll(async () => {
    await reiniciarBase(URL_PRUEBAS!)
    await migrar(URL_PRUEBAS!)
    await sembrar(URL_PRUEBAS!)
    app = await crearAplicacion(
      leerEntorno({
        NODE_ENV: 'test',
        DATABASE_URL: URL_PRUEBAS,
        JWT_SECRETO: 'secreto-de-pruebas-con-mas-de-32-caracteres',
        EXPONER_CODIGOS: 'true',
      }),
      { logger: false },
    )
    await app.init()
    for (const [alias, correo] of [
      ['admin', 'admin@escueladigital.pe'],
      ['docente', 'docente@escueladigital.pe'],
      ['ana', 'estudiante@escueladigital.pe'],
      ['jorge', 'jorge.huanca@correo.pe'],
      ['diego', 'diego.fernandez@correo.pe'],
    ] as const) {
      const r = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ correo, password: 'Escuela2026' })
      tokens[alias] = r.body.accessToken
    }
  })
  afterAll(async () => {
    await app?.close()
  })

  it('la semilla trae un caso de cada situación', async () => {
    expect((await cronogramaDe(1, 1)).situacion).toBe('AL_DIA')
    expect((await cronogramaDe(4, 1)).situacion).toBe('ATRASADO')
    expect((await cronogramaDe(3, 2)).situacion).toBe('COMPLETO')
    expect((await cronogramaDe(2, 2)).cuotas[1]!.estado).toBe('EN_REVISION')
    expect((await cronogramaDe(2, 3, 'CURSO')).concepto.nombre).toMatch(/AutoCAD/)
  })

  it('solo el admin ve todos; cada estudiante ve los suyos', async () => {
    expect((await api('get', '/cronogramas', 'ana')).status).toBe(403)
    expect((await api('get', '/mis-cronogramas', 'docente')).status).toBe(403)
    const mios = await api('get', '/mis-cronogramas', 'ana')
    expect(mios.status).toBe(200)
    expect(mios.body.map((c: Cronograma) => c.idEstudiante)).toEqual([1])
  })

  it('exige un plan antes de generar', async () => {
    const r = await api('post', '/programas/3/cronogramas', 'admin').send({
      idsEstudiantes: [1],
      primerVencimiento: HOY,
    })
    expect(r.status).toBe(409)
    expect(r.body.mensaje).toMatch(/plan de pagos/)
  })

  it('genera cuotas mensuales, no repite y congela los montos', async () => {
    const plan = { montoMatricula: 0, precio: 100, numeroCuotas: 3, frecuencia: 'MENSUAL' }
    expect((await api('put', '/programas/3/plan-pago', 'ana').send(plan)).status).toBe(403)
    expect((await api('put', '/programas/3/plan-pago', 'admin').send(plan)).status).toBe(200)
    // Dos administradores a la vez: solo uno crea el cronograma.
    const cuerpo = { idsEstudiantes: [1, 999], primerVencimiento: HOY }
    const rs = await Promise.all(
      [1, 2].map(() => api('post', '/programas/3/cronogramas', 'admin').send(cuerpo)),
    )
    const deAna = rs.map((r) => r.body[0])
    expect(deAna.filter((x) => x.ok)).toHaveLength(1)
    expect(deAna.find((x) => !x.ok).mensaje).toMatch(/Ya tiene un cronograma/)
    expect(rs[0]!.body[1]).toMatchObject({ ok: false, mensaje: 'Estudiante no encontrado' })

    await api('put', '/programas/3/plan-pago', 'admin').send({ ...plan, precio: 500 })
    const c = await cronogramaDe(1, 3)
    expect(c.total).toBe(100)
    expect(c.cuotas.map((q) => [q.numero, q.monto, q.fechaVencimiento])).toEqual([
      [1, 33.33, HOY],
      [2, 33.33, sumarMeses(HOY, 1)],
      [3, 33.34, sumarMeses(HOY, 2)],
    ])
    expect((await api('delete', '/programas/3', 'admin')).status).toBe(409)
  })

  it('el estudiante informa, el admin rechaza con motivo y luego verifica', async () => {
    const c = await cronogramaDe(1, 3)
    const ruta = `/cuotas/${c.cuotas[0]!.idCuota}/pagos`
    const img = 'data:image/png;base64,iVBORw0KGgo='
    const datos = {
      medio: 'YAPE',
      numeroOperacion: 'OP-1',
      fechaPago: HOY,
      comprobanteUrl: img,
    }
    expect((await api('post', ruta, 'jorge').send(datos)).status).toBe(404)
    expect((await api('post', ruta, 'ana').send({ ...datos, numeroOperacion: '' })).status).toBe(
      422,
    )
    // Doble clic: un solo pago.
    const dobles = await Promise.all([1, 2].map(() => api('post', ruta, 'ana').send(datos)))
    expect(dobles.map((r) => r.status).sort()).toEqual([201, 409])

    let actual = await cronogramaDe(1, 3)
    expect(actual.cuotas[0]!.estado).toBe('EN_REVISION')
    const { idPago, tieneComprobante } = actual.cuotas[0]!.pagos[0]!
    expect(tieneComprobante).toBe(true)
    expect((await api('get', `/pagos/${idPago}/comprobante`, 'ana')).body.url).toBe(img)
    expect((await api('get', `/pagos/${idPago}/comprobante`, 'jorge')).status).toBe(404)
    expect(
      (await api('post', `/pagos/${idPago}/revisar`, 'ana').send({ aprobado: true })).status,
    ).toBe(403)
    expect((await api('post', `/cronogramas/${c.idCronograma}/anular`, 'admin')).status).toBe(409)

    const revisar = (id: number, cuerpo: object) =>
      api('post', `/pagos/${id}/revisar`, 'admin').send(cuerpo)
    expect((await revisar(idPago, { aprobado: false })).status).toBe(422)
    const rechazo = await revisar(idPago, { aprobado: false, observacion: 'No se lee' })
    expect(rechazo.body.cuotas[0]).toMatchObject({
      estado: 'PENDIENTE',
      pagos: [{ estado: 'RECHAZADO', observacion: 'No se lee' }],
    })
    // El número de un pago rechazado se puede volver a usar.
    expect((await api('post', ruta, 'ana').send(datos)).status).toBe(201)
    actual = await cronogramaDe(1, 3)
    const nuevo = actual.cuotas[0]!.pagos[0]!
    const ok = await revisar(nuevo.idPago, { aprobado: true })
    expect(ok.body.cuotas[0].estado).toBe('PAGADA')
    expect((await revisar(nuevo.idPago, { aprobado: true })).status).toBe(409)
    expect((await api('post', ruta, 'ana').send(datos)).status).toBe(409)
    // El mismo número de operación no paga otra cuota.
    const otra = await api('post', `/cuotas/${c.cuotas[1]!.idCuota}/pagos`, 'ana').send(datos)
    expect(otra.body.codigo).toBe('DUPLICADO')
  })

  it('el pago del admin entra verificado y completa el programa', async () => {
    const c = await cronogramaDe(1, 3)
    let ultimo
    for (const q of c.cuotas.slice(1)) {
      ultimo = await api('post', `/cuotas/${q.idCuota}/pagos`, 'admin').send({
        medio: 'EFECTIVO',
        fechaPago: HOY,
      })
      expect(ultimo.status, JSON.stringify(ultimo.body)).toBe(201)
    }
    expect(ultimo!.body).toMatchObject({ situacion: 'COMPLETO', saldo: 0, pagado: 100 })
    // Anular un pago mal registrado lo devuelve a pendiente.
    const idPago = ultimo!.body.cuotas[2].pagos[0].idPago
    const r = await api('post', `/pagos/${idPago}/revisar`, 'admin').send({
      aprobado: false,
      observacion: 'Registrado por error',
    })
    expect(r.body).toMatchObject({ situacion: 'AL_DIA', cuotasPagadas: 2 })
  })

  it('el atraso no cierra los cursos; el admin los deshabilita y habilita a mano', async () => {
    const c = await cronogramaDe(4, 1)
    expect(c).toMatchObject({ situacion: 'ATRASADO', cursosDeshabilitados: false })
    expect(c.diasAtraso).toBeGreaterThan(2)
    // Diego lleva BIM 2 (curso 2, matrícula 5).
    const codigos = async () => {
      const [curso, evs, progreso] = await Promise.all(
        ['/cursos/2', '/cursos/2/evaluaciones', '/matriculas/5/progreso'].map((r) =>
          api('get', r, 'diego'),
        ),
      )
      return [curso!.status, evs!.status, progreso!.status]
    }
    const agenda = async () =>
      (await api('get', '/mi-agenda', 'diego')).body.length +
      (await api('get', '/mis-sesiones', 'diego')).body.length
    const matricula = async () =>
      (await api('get', '/mis-matriculas', 'diego')).body.find(
        (m: { idCurso: number }) => m.idCurso === 2,
      )
    expect(await codigos()).toEqual([200, 200, 200])
    expect(await agenda()).toBeGreaterThan(0)

    const ruta = `/cronogramas/${c.idCronograma}/acceso`
    const cerrar = { cursosDeshabilitados: true }
    expect((await api('patch', ruta, 'diego').send(cerrar)).status).toBe(403)
    const r = await api('patch', ruta, 'admin').send(cerrar)
    expect(r.body.cursosDeshabilitados).toBe(true)
    expect(await codigos()).toEqual([403, 403, 403])
    expect(await agenda()).toBe(0)
    expect(await matricula()).toMatchObject({ estado: 'ACTIVA', deshabilitadaPorPago: true })
    // Ana, del mismo curso y al día, sigue entrando.
    expect((await api('get', '/cursos/2', 'ana')).status).toBe(200)

    await api('patch', ruta, 'admin').send({ cursosDeshabilitados: false })
    expect(await codigos()).toEqual([200, 200, 200])
    expect(await matricula()).toMatchObject({ deshabilitadaPorPago: false })
  })

  it('reprogramar una cuota vencida pone al día; la pagada no se mueve', async () => {
    const c = await cronogramaDe(4, 1)
    const vencida = c.cuotas.find((q) => q.estado === 'VENCIDA')!
    const cuerpo = { fechaVencimiento: sumarMeses(HOY, 1) }
    const r = await api('patch', `/cuotas/${vencida.idCuota}`, 'admin').send(cuerpo)
    expect(r.body.situacion).toBe('AL_DIA')
    expect(
      (await api('patch', `/cuotas/${c.cuotas[0]!.idCuota}`, 'admin').send(cuerpo)).status,
    ).toBe(409)
  })

  it('un cronograma anulado no recibe pagos y permite generar otro', async () => {
    const c = await cronogramaDe(4, 1)
    expect((await api('post', `/cronogramas/${c.idCronograma}/anular`, 'admin')).status).toBe(200)
    const pendiente = c.cuotas.find((q) => q.estado === 'PENDIENTE')!
    const r = await api('post', `/cuotas/${pendiente.idCuota}/pagos`, 'admin').send({
      medio: 'EFECTIVO',
      fechaPago: HOY,
    })
    expect(r.status).toBe(409)
    const otro = await api('post', '/programas/1/cronogramas', 'admin').send({
      idsEstudiantes: [4],
      primerVencimiento: HOY,
    })
    expect(otro.body[0].ok).toBe(true)
  })

  it('un curso suelto tiene su propio plan y cronograma', async () => {
    const generar = (idCurso: number, idsEstudiantes: number[]) =>
      api('post', `/cursos/${idCurso}/cronogramas`, 'admin').send({
        idsEstudiantes,
        primerVencimiento: HOY,
      })
    const plan = { montoMatricula: 20, precio: 300, numeroCuotas: 2, frecuencia: 'QUINCENAL' }
    expect((await generar(2, [2])).body.mensaje).toMatch(/plan de pagos del curso/)
    expect((await api('put', '/cursos/2/plan-pago', 'ana').send(plan)).status).toBe(403)
    expect((await api('put', '/cursos/999/plan-pago', 'admin').send(plan)).status).toBe(404)
    // Guardar dos veces corrige el plan en vez de duplicarlo, y no toca el del programa 2.
    await api('put', '/cursos/2/plan-pago', 'admin').send({ ...plan, precio: 1 })
    expect((await api('put', '/cursos/2/plan-pago', 'admin').send(plan)).status).toBe(200)
    const planes = (await api('get', '/admin/planes-pago', 'admin')).body
    expect(planes.filter((p: ConceptoPago) => p.id === 2)).toEqual([
      {
        tipo: 'PROGRAMA',
        id: 2,
        montoMatricula: 80,
        precio: 600,
        numeroCuotas: 3,
        frecuencia: 'MENSUAL',
      },
      { tipo: 'CURSO', id: 2, ...plan },
    ])

    // Ana ya paga el programa 1, que incluye el curso 2: no se le cobra dos veces.
    const r = await generar(2, [2, 1])
    expect(r.body.map((x: { ok: boolean }) => x.ok)).toEqual([true, false])
    expect(r.body[1].mensaje).toMatch(/Ya paga el programa/)
    expect((await generar(2, [2])).body[0].mensaje).toMatch(/Ya tiene un cronograma/)
    expect(await cronogramaDe(2, 2, 'CURSO')).toMatchObject({ total: 320, situacion: 'AL_DIA' })
  })

  it('deshabilitar por el cronograma de un curso cierra solo ese curso', async () => {
    // Jorge lleva el curso 3 (matrícula 7), que paga suelto.
    const deshabilitadas = async () =>
      (await api('get', '/mis-matriculas', 'jorge')).body
        .filter((m: { deshabilitadaPorPago: boolean }) => m.deshabilitadaPorPago)
        .map((m: { idCurso: number }) => m.idCurso)
    const cambiar = async (idCurso: number, cursosDeshabilitados: boolean) => {
      const { idCronograma } = await cronogramaDe(2, idCurso, 'CURSO')
      await api('patch', `/cronogramas/${idCronograma}/acceso`, 'admin').send({
        cursosDeshabilitados,
      })
    }
    // Cerrar el curso 2 no afecta al 3, aunque el programa 2 y el curso 2 compartan número.
    await cambiar(2, true)
    expect(await deshabilitadas()).toEqual([])
    expect((await api('get', '/cursos/3/evaluaciones', 'jorge')).status).toBe(200)
    await cambiar(3, true)
    expect(await deshabilitadas()).toEqual([3])
    expect((await api('get', '/cursos/3/evaluaciones', 'jorge')).status).toBe(403)
    await cambiar(3, false)
    expect((await api('get', '/cursos/3/evaluaciones', 'jorge')).status).toBe(200)
  })

  it('al matricular se genera solo el cronograma, sin repetirlo', async () => {
    // María (3) paga el programa 2 completo: el curso 4 no le genera nada. Ana (1) no lo paga.
    const matricular = (idCurso: number, idsEstudiantes: number[]) =>
      api('post', `/cursos/${idCurso}/matriculas`, 'admin').send({ idsEstudiantes })
    const r = await matricular(4, [3, 1])
    expect(r.body.map((x: { mensaje: string }) => x.mensaje)).toEqual([
      'Matriculado',
      'Matriculado, con cronograma de pagos',
    ])
    const programa = await cronogramaDe(1, 2)
    expect(programa.cuotas.map((q) => q.fechaVencimiento)).toEqual(
      [0, 1, 2, 3].map((i) => sumarMeses(HOY, i)),
    )

    // Diego: el plan propio del curso 4 gana al del programa; cada 15 días y con aviso previo.
    const plan = { montoMatricula: 0, precio: 100, numeroCuotas: 2, frecuencia: 'QUINCENAL' }
    await api('put', '/cursos/4/plan-pago', 'admin').send(plan)
    expect((await api('get', '/cursos/4/cobro', 'ana')).body).toEqual({ plan: null })
    expect((await api('get', '/cursos/4/cobro', 'diego')).body.plan).toMatchObject({
      tipo: 'CURSO',
      ...plan,
    })
    // Doble clic: una matrícula y un cronograma.
    const dobles = await Promise.all(
      [1, 2].map(() => api('post', '/matriculas', 'diego').send({ idCurso: 4 })),
    )
    expect(dobles.map((x) => x.status).sort()).toEqual([201, 409])
    const deDiego = (await api('get', '/mis-cronogramas', 'diego')).body.filter((c: Cronograma) =>
      mismoConcepto(c.concepto, { tipo: 'CURSO', id: 4 }),
    ) as Cronograma[]
    expect(deDiego).toHaveLength(1)
    const en15 = new Date(Date.parse(HOY) + 15 * 86_400_000).toISOString().slice(0, 10)
    expect(deDiego[0]!.cuotas.map((q) => q.fechaVencimiento)).toEqual([HOY, en15])
  })

  it('matricular en dos cursos del mismo programa a la vez genera un solo cronograma', async () => {
    // Jorge: se anula el del programa 2 para volver a cobrarlo. Los cursos 4 y 5 son de ese programa.
    const previo = await cronogramaDe(2, 2)
    const pago = previo.cuotas.flatMap((q) => q.pagos).find((p) => p.estado === 'POR_VERIFICAR')!
    await api('post', `/pagos/${pago.idPago}/revisar`, 'admin').send({ aprobado: true })
    await api('post', `/cronogramas/${previo.idCronograma}/anular`, 'admin')
    // Un curso nuevo del programa 2, sin plan propio ni prerrequisitos.
    await api('put', '/cursos/5/prerrequisitos', 'admin').send({ idsCursos: [] })
    const nuevo = await api('post', '/cursos', 'admin').send({
      codigo: 'PRG-2',
      nombre: 'Curso del programa 2',
      nivel: 'BASICO',
      modalidad: 'SINCRONO',
      duracionHoras: 10,
      capacidadMaxima: 10,
      notaAprobatoria: 11,
      fechaInicio: HOY,
      fechaFin: sumarMeses(HOY, 2),
      idPrograma: 2,
    })
    expect(nuevo.status, JSON.stringify(nuevo.body)).toBe(201)
    const rs = await Promise.all(
      [5, nuevo.body.idCurso].map((id) =>
        api('post', `/cursos/${id}/matriculas`, 'admin').send({ idsEstudiantes: [2] }),
      ),
    )
    expect(rs.map((x) => x.body[0].mensaje).sort()).toEqual([
      'Matriculado',
      'Matriculado, con cronograma de pagos',
    ])
  })
})
