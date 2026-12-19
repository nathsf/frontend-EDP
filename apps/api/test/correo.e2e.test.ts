/**
 * Envío real del código de verificación por SMTP, contra un servidor SMTP local.
 * Necesita DATABASE_URL_PRUEBAS.
 */
import type { AddressInfo } from 'node:net'
import type { INestApplication } from '@nestjs/common'
import { SMTPServer } from 'smtp-server'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { crearAplicacion } from '../src/aplicacion'
import { leerEntorno } from '../src/config/entorno'
import { migrar, reiniciarBase } from '../src/database/migrar'
import { sembrar } from '../src/database/semilla'

const URL_PRUEBAS = process.env.DATABASE_URL_PRUEBAS

describe.skipIf(!URL_PRUEBAS)('Código de verificación por correo (SMTP)', () => {
  let app: INestApplication
  let smtp: SMTPServer
  let rechazar = false
  const recibidos: { para: string; datos: string }[] = []
  let token = ''

  beforeAll(async () => {
    smtp = new SMTPServer({
      authOptional: true,
      disabledCommands: ['STARTTLS'],
      onRcptTo(_direccion, _sesion, cb) {
        cb(
          rechazar
            ? Object.assign(new Error('Buzón no disponible'), { responseCode: 550 })
            : undefined,
        )
      },
      onData(stream, sesion, cb) {
        let datos = ''
        stream.on('data', (c: Buffer) => (datos += c.toString()))
        stream.on('end', () => {
          recibidos.push({ para: sesion.envelope.rcptTo[0]!.address, datos })
          cb()
        })
      },
    })
    await new Promise<void>((ok) => smtp.listen(0, '127.0.0.1', ok))
    const puerto = (smtp.server.address() as AddressInfo).port

    await reiniciarBase(URL_PRUEBAS!)
    await migrar(URL_PRUEBAS!)
    await sembrar(URL_PRUEBAS!)
    app = await crearAplicacion(
      leerEntorno({
        NODE_ENV: 'test',
        DATABASE_URL: URL_PRUEBAS,
        JWT_SECRETO: 'secreto-de-pruebas-con-mas-de-32-caracteres',
        EXPONER_CODIGOS: 'true',
        SMTP_HOST: '127.0.0.1',
        SMTP_PORT: String(puerto),
        CORREO_REMITENTE: 'Escuela <no-responder@escueladigital.pe>',
      }),
      { logger: false },
    )
    await app.init()
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ correo: 'admin@escueladigital.pe', password: 'Escuela2026' })
    token = login.body.accessToken
  })
  afterAll(async () => {
    await app?.close()
    await new Promise<void>((ok) => smtp?.close(() => ok()))
  })

  const api = () => request(app.getHttpServer())

  it('envía el código al correo del admin y no lo expone en la respuesta', async () => {
    const r = await api()
      .post('/api/v1/verificaciones')
      .set('Authorization', `Bearer ${token}`)
      .send({ accion: 'SUSPENDER' })
    expect(r.status, JSON.stringify(r.body)).toBeLessThan(300)
    expect(r.body).not.toHaveProperty('codigoSimulado')
    const correo = recibidos.at(-1)!
    expect(correo.para).toBe('admin@escueladigital.pe')
    const valor = /es (\d{6})\. Vence/.exec(correo.datos)?.[1]
    expect(valor).toMatch(/^\d{6}$/)

    const ok = await api()
      .patch('/api/v1/matriculas/5/estado')
      .set('Authorization', `Bearer ${token}`)
      .send({ estado: 'SUSPENDIDA', codigo: valor })
    expect(ok.status, JSON.stringify(ok.body)).toBe(200)
    expect(ok.body.estado).toBe('SUSPENDIDA')
  })

  it('avisa si el correo no se pudo enviar', async () => {
    rechazar = true
    const r = await api()
      .post('/api/v1/verificaciones')
      .set('Authorization', `Bearer ${token}`)
      .send({ accion: 'RETIRAR' })
    rechazar = false
    expect(r.status).toBe(503)
    expect(r.body.mensaje).toBe(
      'No se pudo enviar el código a tu correo. Inténtalo de nuevo en un momento.',
    )
  })
})
