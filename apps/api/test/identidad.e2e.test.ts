/**
 * Consulta de DNI/RUC con el proveedor apiperu.pe, contra un servidor local que imita su API.
 * Comprueba el token, la caché en la base y el manejo de fallas. Necesita DATABASE_URL_PRUEBAS.
 */
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { INestApplication } from '@nestjs/common'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { crearAplicacion } from '../src/aplicacion'
import { leerEntorno } from '../src/config/entorno'
import { migrar, reiniciarBase } from '../src/database/migrar'

const URL_PRUEBAS = process.env.DATABASE_URL_PRUEBAS

const PERSONAS: Record<string, object> = {
  '27427864': {
    numero: '27427864',
    nombres: 'JOSE PEDRO',
    apellido_paterno: 'CASTILLO',
    apellido_materno: 'TERRONES',
  },
  '71234567': {
    numero: '71234567',
    nombres: 'ANA',
    apellido_paterno: 'QUISPE',
    apellido_materno: 'MAMANI',
  },
}
const EMPRESAS: Record<string, object> = {
  '20552103816': {
    ruc: '20552103816',
    nombre_o_razon_social: 'AGROVET MARKET S.A.',
    estado: 'ACTIVO',
    condicion: 'HABIDO',
  },
  '10712345671': {
    ruc: '10712345671',
    nombre_o_razon_social: 'QUISPE MAMANI ANA',
    estado: 'ACTIVO',
    condicion: 'HABIDO',
  },
}

describe.skipIf(!URL_PRUEBAS)('Consulta de DNI/RUC con apiperu.pe', () => {
  let app: INestApplication
  let stub: Server
  let caido = false
  const pedidos: string[] = []

  beforeAll(async () => {
    stub = createServer((req, res) => {
      let cuerpo = ''
      req.on('data', (c) => (cuerpo += c))
      req.on('end', () => {
        const datos = JSON.parse(cuerpo || '{}') as { dni?: string; ruc?: string }
        pedidos.push(`${req.url} ${datos.dni ?? datos.ruc}`)
        const responder = (status: number, body: object) => {
          res.writeHead(status, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify(body))
        }
        if (caido) return responder(500, { success: false, message: 'Server Error' })
        if (req.headers.authorization !== 'Bearer token-de-prueba') {
          return responder(401, { success: false, message: 'Unauthenticated.' })
        }
        const data = req.url === '/dni' ? PERSONAS[datos.dni!] : EMPRESAS[datos.ruc!]
        if (!data) {
          return responder(404, {
            success: false,
            message: `No se encontró ${req.url === '/dni' ? 'DNI' : 'RUC'}`,
          })
        }
        responder(200, { success: true, message: 'exito', data })
      })
    })
    await new Promise<void>((ok) => stub.listen(0, '127.0.0.1', ok))
    const puerto = (stub.address() as AddressInfo).port

    await reiniciarBase(URL_PRUEBAS!)
    await migrar(URL_PRUEBAS!)
    app = await crearAplicacion(
      leerEntorno({
        NODE_ENV: 'test',
        DATABASE_URL: URL_PRUEBAS,
        JWT_SECRETO: 'secreto-de-pruebas-con-mas-de-32-caracteres',
        APIPERU_TOKEN: 'token-de-prueba',
        APIPERU_URL: `http://127.0.0.1:${puerto}`,
      }),
      { logger: false },
    )
    await app.init()
  })
  afterAll(async () => {
    await app?.close()
    await new Promise((ok) => stub?.close(ok))
  })

  const consultar = (tipo: string, numero: string) =>
    request(app.getHttpServer()).get(`/api/v1/consultas/${tipo}/${numero}`)

  it('consulta RENIEC por apiperu y guarda la respuesta', async () => {
    const r = await consultar('DNI', '27427864')
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body).toMatchObject({
      fuente: 'RENIEC',
      nombres: 'Jose Pedro',
      apellidos: 'Castillo Terrones',
    })
    const antes = pedidos.length
    // La segunda vez sale de la base: no gasta cuota.
    expect((await consultar('DNI', '27427864')).body.nombres).toBe('Jose Pedro')
    expect(pedidos.length).toBe(antes)
  })

  it('consulta SUNAT y completa el titular de un RUC10', async () => {
    const r20 = await consultar('RUC20', '20552103816')
    expect(r20.body).toMatchObject({
      razonSocial: 'AGROVET MARKET S.A.',
      estado: 'ACTIVO',
      condicion: 'HABIDO',
    })
    const r10 = await consultar('RUC10', '10712345671')
    expect(r10.body).toMatchObject({
      razonSocial: 'QUISPE MAMANI ANA',
      nombres: 'Ana',
      apellidos: 'Quispe Mamani',
    })
  })

  it('responde 404 si el documento no existe y 503 si el servicio falla', async () => {
    const no = await consultar('DNI', '40000001')
    expect(no.status).toBe(404)
    expect(no.body.mensaje).toBe('RENIEC no encontró ese DNI')
    caido = true
    const falla = await consultar('DNI', '40000002')
    expect(falla.status).toBe(503)
    expect(falla.body.mensaje).toContain('No pudimos consultar RENIEC')
    // Lo ya guardado sigue respondiendo aunque el servicio esté caído.
    expect((await consultar('DNI', '27427864')).status).toBe(200)
    caido = false
  })

  it('no gasta cuota con números mal escritos', async () => {
    const antes = pedidos.length
    expect((await consultar('RUC20', '20552103817')).status).toBe(422)
    expect((await consultar('DNI', '1234')).status).toBe(422)
    expect(pedidos.length).toBe(antes)
  })

  it('limita las consultas nuevas por IP', async () => {
    let ultimo = 0
    for (let i = 0; i < 16; i++) {
      ultimo = (await consultar('DNI', String(41000000 + i))).status
    }
    expect(ultimo).toBe(429)
  })
})
