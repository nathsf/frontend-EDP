import { describe, expect, it, vi } from 'vitest'
import { nombrePropio, ProveedorApiPeru, ProveedorNoDisponible } from './proveedores'

const responder = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status }))

describe('ProveedorApiPeru', () => {
  it('consulta un DNI con el token y arma nombres y apellidos', async () => {
    const fetchFn = responder(200, {
      success: true,
      message: 'exito',
      data: {
        numero: '27427864',
        codigo_verificacion: '7',
        nombres: 'JOSE PEDRO',
        apellido_paterno: 'CASTILLO',
        apellido_materno: 'TERRONES',
        nombre_completo: 'CASTILLO TERRONES, JOSE PEDRO',
      },
    })
    const p = new ProveedorApiPeru('tok', 'https://api.apiperu.pe', fetchFn)
    expect(await p.dni('27427864')).toEqual({
      fuente: 'RENIEC',
      numero: '27427864',
      nombres: 'Jose Pedro',
      apellidos: 'Castillo Terrones',
      razonSocial: null,
      estado: null,
      condicion: null,
    })
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.apiperu.pe/dni')
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok')
    expect(init.body).toBe('{"dni":"27427864"}')
  })

  it('consulta un RUC', async () => {
    const p = new ProveedorApiPeru(
      'tok',
      undefined,
      responder(200, {
        success: true,
        data: {
          ruc: '20552103816',
          nombre_o_razon_social: 'AGROVET MARKET S.A.',
          estado: 'ACTIVO',
          condicion: 'HABIDO',
        },
      }),
    )
    expect(await p.ruc('20552103816')).toMatchObject({
      fuente: 'SUNAT',
      razonSocial: 'AGROVET MARKET S.A.',
      estado: 'ACTIVO',
      condicion: 'HABIDO',
    })
  })

  it('distingue "no existe" de una falla del servicio', async () => {
    const noExiste = new ProveedorApiPeru(
      'tok',
      undefined,
      responder(404, { success: false, message: 'No se encontró DNI' }),
    )
    expect(await noExiste.dni('12345678')).toBeNull()
    const sinCuota = new ProveedorApiPeru(
      'tok',
      undefined,
      responder(429, { success: false, message: 'Too Many Requests' }),
    )
    await expect(sinCuota.dni('12345678')).rejects.toBeInstanceOf(ProveedorNoDisponible)
    const caido = new ProveedorApiPeru(
      'tok',
      undefined,
      vi.fn(async () => {
        throw new TypeError('fetch failed')
      }),
    )
    await expect(caido.ruc('20552103816')).rejects.toBeInstanceOf(ProveedorNoDisponible)
  })
})

describe('nombrePropio', () => {
  it('respeta tildes, Ñ y guiones', () => {
    expect(nombrePropio('MARÍA DEL PILAR ÑAHUI-QUISPE')).toBe('María Del Pilar Ñahui-Quispe')
    expect(nombrePropio('  ')).toBeNull()
  })
})
