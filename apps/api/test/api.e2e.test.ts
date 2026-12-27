/**
 * Pruebas de punta a punta contra MySQL real, con los datos de ejemplo del API simulado.
 * Necesitan DATABASE_URL_PRUEBAS (una base que se borra en cada corrida), p. ej.:
 *   DATABASE_URL_PRUEBAS=mysql://escuela:escuela@localhost:3306/escuela_digital_test pnpm test
 */
import type { INestApplication } from '@nestjs/common'
import { createConnection } from 'mysql2/promise'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { crearAplicacion } from '../src/aplicacion'
import { leerEntorno } from '../src/config/entorno'
import { migrar, reiniciarBase } from '../src/database/migrar'
import { sembrar } from '../src/database/semilla'

const URL_PRUEBAS = process.env.DATABASE_URL_PRUEBAS
const CLAVE = 'Escuela2026'

describe.skipIf(!URL_PRUEBAS)('API /api/v1 (MySQL)', () => {
  let app: INestApplication
  const tokens: Record<string, string> = {}

  const http = () => request(app.getHttpServer())
  const api = (
    metodo: 'get' | 'post' | 'put' | 'patch' | 'delete',
    ruta: string,
    quien?: string,
  ) => {
    const r = http()[metodo](`/api/v1${ruta}`)
    return quien ? r.set('Authorization', `Bearer ${tokens[quien]}`) : r
  }
  async function entrar(alias: string, correo: string) {
    const r = await api('post', '/auth/login').send({ correo, password: CLAVE })
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    tokens[alias] = r.body.accessToken
    return r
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
    await entrar('admin', 'admin@escueladigital.pe')
    await entrar('docente', 'docente@escueladigital.pe')
    await entrar('ana', 'estudiante@escueladigital.pe')
    await entrar('jorge', 'jorge.huanca@correo.pe')
    await entrar('diego', 'diego.fernandez@correo.pe')
  })
  afterAll(async () => {
    await app?.close()
  })

  describe('auth', () => {
    it('rechaza credenciales malas con { codigo, mensaje }', async () => {
      const r = await api('post', '/auth/login').send({
        correo: 'admin@escueladigital.pe',
        password: 'otra1234',
      })
      expect(r.status).toBe(401)
      expect(r.body).toEqual({
        codigo: 'CREDENCIALES_INVALIDAS',
        mensaje: 'Correo o contraseña incorrectos',
      })
    })

    it('devuelve el usuario con sus roles', async () => {
      const r = await api('get', '/auth/yo', 'docente')
      expect(r.status).toBe(200)
      expect(r.body).toMatchObject({ correo: 'docente@escueladigital.pe', roles: ['DOCENTE'] })
      expect(r.body).not.toHaveProperty('passwordHash')
    })

    it('renueva con la cookie, la rota y cierra todo si se reusa la vieja', async () => {
      const login = await entrar('temp', 'lucia.torres@escueladigital.pe')
      const cookie = login.headers['set-cookie']![0]!.split(';')[0]!
      expect(login.headers['set-cookie']![0]).toMatch(/HttpOnly/i)
      const r1 = await api('post', '/auth/refresh').set('Cookie', cookie)
      expect(r1.status).toBe(200)
      expect(r1.body.accessToken).toBeTruthy()
      const nueva = r1.headers['set-cookie']![0]!.split(';')[0]!
      expect(nueva).not.toBe(cookie)
      // Reusar la cookie anterior se trata como robo: se revocan todas.
      expect((await api('post', '/auth/refresh').set('Cookie', cookie)).status).toBe(401)
      expect((await api('post', '/auth/refresh').set('Cookie', nueva)).status).toBe(401)
    })

    it('cambia la contraseña con la actual y cierra las otras sesiones', async () => {
      const correo = 'maria.salazar@correo.pe'
      const otra = await api('post', '/auth/login').send({ correo, password: CLAVE })
      const cookieOtra = otra.headers['set-cookie']![0]!.split(';')[0]!
      const esta = await entrar('maria', correo)
      const cookieEsta = esta.headers['set-cookie']![0]!.split(';')[0]!

      const mala = await api('post', '/auth/cambiar-password', 'maria')
        .set('Cookie', cookieEsta)
        .send({ passwordActual: 'NoEsLaClave1', password: 'NuevaClave2027' })
      expect(mala.status).toBe(422)
      expect(mala.body.mensaje).toBe('La contraseña actual no es correcta')

      const debil = await api('post', '/auth/cambiar-password', 'maria')
        .set('Cookie', cookieEsta)
        .send({ passwordActual: CLAVE, password: 'corta' })
      expect(debil.status).toBe(422)

      const ok = await api('post', '/auth/cambiar-password', 'maria')
        .set('Cookie', cookieEsta)
        .send({ passwordActual: CLAVE, password: 'NuevaClave2027' })
      expect(ok.status, JSON.stringify(ok.body)).toBe(200)

      // Sigue la sesión desde la que se cambió; la otra queda cerrada.
      expect((await api('post', '/auth/refresh').set('Cookie', cookieEsta)).status).toBe(200)
      expect((await api('post', '/auth/refresh').set('Cookie', cookieOtra)).status).toBe(401)
      expect((await api('post', '/auth/login').send({ correo, password: CLAVE })).status).toBe(401)
      expect(
        (await api('post', '/auth/login').send({ correo, password: 'NuevaClave2027' })).status,
      ).toBe(200)
    })

    it('no deja cambiar la contraseña sin sesión', async () => {
      const r = await api('post', '/auth/cambiar-password').send({
        passwordActual: CLAVE,
        password: 'NuevaClave2027',
      })
      expect(r.status).toBe(401)
    })

    it('registra estudiantes y valida documento y correo duplicados', async () => {
      const base = {
        nombres: 'Miguel Ángel',
        apellidos: 'Poma Ccanto',
        correo: 'miguel.poma@correo.pe',
        idTipoDocumento: 1,
        numeroDocumento: '46789012',
        password: 'Clave2026',
      }
      const r = await api('post', '/auth/registro').send(base)
      expect(r.status, JSON.stringify(r.body)).toBe(201)
      expect(r.body.usuario.roles).toEqual(['ESTUDIANTE'])
      const dupCorreo = await api('post', '/auth/registro').send(base)
      expect(dupCorreo.body.codigo).toBe('DUPLICADO')
      const dupDoc = await api('post', '/auth/registro').send({ ...base, correo: 'otro@correo.pe' })
      expect(dupDoc.body).toMatchObject({
        codigo: 'DUPLICADO',
        mensaje: 'Ya existe un usuario con ese documento',
        detalles: { numeroDocumento: ['Ya existe un usuario con ese documento'] },
      })
      const dniMalo = await api('post', '/auth/registro').send({
        ...base,
        correo: 'x@correo.pe',
        numeroDocumento: '123',
      })
      expect(dniMalo.status).toBe(422)
    })

    it('exige token y rol', async () => {
      expect((await api('get', '/admin/cursos')).status).toBe(401)
      const r = await api('get', '/admin/cursos', 'ana')
      expect(r.status).toBe(403)
      expect(r.body.codigo).toBe('SIN_PERMISO')
    })
  })

  describe('asistencias', () => {
    it('el docente pasa lista y ve el registro del curso', async () => {
      type Fila = { idMatricula: number; estado: string | null }
      const futura = await api('put', '/sesiones/4/asistencias', 'docente').send({
        asistencias: [{ idMatricula: 4, estado: 'PRESENTE' }],
      })
      expect(futura.status).toBe(409)
      expect(futura.body.mensaje).toBe('Podrás pasar lista cuando empiece la clase')

      // Una clase nueva que ya empezó, aunque el docente no la haya iniciado.
      const nueva = await api('post', '/cursos/2/sesiones', 'docente').send({
        titulo: 'Clase de repaso',
        plataforma: 'JITSI',
        enlace: 'https://meet.jit.si/repaso',
        fechaInicio: new Date(Date.now() - 3_600_000).toISOString(),
        fechaFin: new Date(Date.now() + 3_600_000).toISOString(),
      })
      const id = nueva.body.idSesion as number
      const ruta = `/sesiones/${id}/asistencias`
      const antes = await api('get', ruta, 'docente')
      const activos = (antes.body as Fila[]).length
      expect(activos).toBeGreaterThanOrEqual(2)
      expect((antes.body as Fila[]).every((a) => a.estado === null)).toBe(true)

      const marcar = (idMatricula: number, estado: string, quien = 'docente') =>
        api('put', ruta, quien).send({ asistencias: [{ idMatricula, estado }] })
      expect((await marcar(4, 'TARDANZA')).status).toBe(200)
      expect((await marcar(1, 'PRESENTE')).status).toBe(422) // matrícula de otro curso
      expect((await marcar(4, 'PRESENTE', 'ana')).status).toBe(403)

      const buscar = (r: { body: { sesiones: { idSesion: number }[] } }) =>
        r.body.sesiones.find((s) => s.idSesion === id)
      const parcial = await api('get', '/cursos/2/asistencias', 'docente')
      expect(parcial.status).toBe(200)
      expect(buscar(parcial)).toMatchObject({ sinMarcar: activos - 1 })
      expect(parcial.body.sesiones.some((s: { idSesion: number }) => s.idSesion === 4)).toBe(false)

      // Al finalizar, los que faltan quedan ausentes y no se pisa lo ya marcado.
      await api('patch', `/sesiones/${id}/estado`, 'docente').send({ estado: 'FINALIZADA' })
      const fin = await api('get', ruta, 'docente')
      expect((fin.body as Fila[]).find((a) => a.idMatricula === 4)?.estado).toBe('TARDANZA')
      expect((fin.body as Fila[]).find((a) => a.idMatricula === 5)?.estado).toBe('AUSENTE')
      expect(buscar(await api('get', '/cursos/2/asistencias', 'docente'))).toMatchObject({
        sinMarcar: 0,
      })

      await api('patch', `/sesiones/${id}/estado`, 'docente').send({ estado: 'CANCELADA' })
      expect((await marcar(4, 'PRESENTE')).status).toBe(409)
      expect(buscar(await api('get', '/cursos/2/asistencias', 'docente'))).toBeUndefined()
      expect((await api('get', '/cursos/2/asistencias', 'ana')).status).toBe(403)
    })
  })

  describe('catálogo y cursos', () => {
    it('lista solo cursos publicados o en curso, con filtros', async () => {
      const r = await api('get', '/cursos')
      expect(r.body.map((c: { codigo: string }) => c.codigo).sort()).toEqual([
        'ACAD-2D',
        'BIM-2',
        'S10-PRES',
      ])
      const bim2 = r.body.find((c: { codigo: string }) => c.codigo === 'BIM-2')
      expect(bim2).toMatchObject({
        programa: { nombre: 'Especialización BIM' },
        cupoLleno: false,
        prerrequisitos: [{ codigo: 'BIM-1' }],
      })
      expect(bim2.docentes).toHaveLength(1)
      const asinc = await api('get', '/cursos?modalidad=ASINCRONO')
      expect(asinc.body.map((c: { codigo: string }) => c.codigo)).toEqual(['ACAD-2D'])
      expect((await api('get', '/cursos/codigo/MSP-OBRA')).status).toBe(404)
    })

    it('envía las cifras de cupos solo a docentes y admins', async () => {
      const rutas = ['/cursos', '/cursos/codigo/BIM-2']
      for (const ruta of rutas) {
        for (const quien of [undefined, 'ana', 'docente', 'admin']) {
          const { body } = await api('get', ruta, quien)
          const c = Array.isArray(body) ? body.find((x) => x.codigo === 'BIM-2') : body
          expect(c.cupoLleno).toBe(false)
          if (quien === 'docente' || quien === 'admin') {
            expect(c).toMatchObject({ matriculasActivas: 2, capacidadMaxima: expect.any(Number) })
          } else {
            expect(c).not.toHaveProperty('matriculasActivas')
            expect(c).not.toHaveProperty('capacidadMaxima')
          }
        }
      }
      // El aula del estudiante tampoco las recibe.
      const aula = await api('get', '/cursos/2', 'ana')
      expect(aula.status).toBe(200)
      expect(aula.body).not.toHaveProperty('matriculasActivas')
      expect(aula.body).not.toHaveProperty('capacidadMaxima')
    })

    it('no publica un curso sin docente, módulo ni lección', async () => {
      const r = await api('post', '/cursos/5/publicar', 'admin')
      expect(r.status).toBe(409)
      expect(r.body.mensaje).toContain('un docente responsable')
    })

    it('asigna un solo docente por curso y el nuevo reemplaza a los anteriores', async () => {
      const ids = (r: { body: { docentes: { idDocente: number }[] } }) =>
        r.body.docentes.map((d) => d.idDocente)
      const asignar = (cuerpo: object, quien = 'admin') =>
        api('put', '/cursos/4/docente', quien).send(cuerpo)

      expect((await asignar({ idDocente: 1 }, 'docente')).status).toBe(403)
      expect((await asignar({ docentes: [{ idDocente: 1 }, { idDocente: 2 }] })).status).toBe(422)
      expect((await asignar({ idDocente: 999 })).body.codigo).toBe('REFERENCIA_INVALIDA')
      expect(ids(await api('get', '/cursos/4', 'admin'))).toEqual([2])

      // Curso de antes de la regla, con dos docentes: se conserva hasta que el admin elige.
      const c = await createConnection(URL_PRUEBAS!)
      await c.query('INSERT INTO curso_docentes VALUES (4, 1, FALSE)')
      await c.end()
      expect(ids(await api('get', '/cursos/4', 'admin'))).toEqual([1, 2])
      const r = await asignar({ idDocente: 1 })
      expect(r.status).toBe(200)
      expect(r.body.docentes).toMatchObject([{ idDocente: 1, esResponsable: true }])

      // A la vez: gana uno, nunca quedan los dos.
      await Promise.all([asignar({ idDocente: 1 }), asignar({ idDocente: 2 })])
      expect(ids(await api('get', '/cursos/4', 'admin'))).toHaveLength(1)
      expect(ids(await asignar({ idDocente: 2 }))).toEqual([2])
    })

    it('evita ciclos de prerrequisitos', async () => {
      const r = await api('put', '/cursos/1/prerrequisitos', 'admin').send({ idsCursos: [2] })
      expect(r.status).toBe(409)
      expect(r.body.mensaje).toContain('ciclo')
    })

    it('crea un curso en borrador y valida el código único', async () => {
      const datos = {
        codigo: 'DYN-1',
        nombre: 'Dynamo para Revit',
        nivel: 'AVANZADO',
        modalidad: 'ASINCRONO',
        duracionHoras: 20,
        capacidadMaxima: 20,
        notaAprobatoria: 12,
        fechaInicio: '2027-02-01',
        fechaFin: '2027-03-01',
        idPrograma: 1,
      }
      const r = await api('post', '/cursos', 'admin').send(datos)
      expect(r.status).toBe(201)
      expect(r.body).toMatchObject({ estado: 'BORRADOR', programa: { idPrograma: 1 } })
      expect((await api('post', '/cursos', 'admin').send(datos)).body.codigo).toBe('DUPLICADO')
    })
  })

  describe('matrículas', () => {
    it('aplica prerrequisitos y cupo', async () => {
      const pre = await api('post', '/matriculas', 'jorge').send({ idCurso: 2 })
      expect(pre.status).toBe(409)
      expect(pre.body.codigo).toBe('PRERREQUISITOS_PENDIENTES')
      // ACAD-2D tiene cupo 3 y 2 matrículas activas.
      const ok = await api('post', '/matriculas', 'ana').send({ idCurso: 3 })
      expect(ok.status, JSON.stringify(ok.body)).toBe(201)
      expect(ok.body).toMatchObject({ estado: 'ACTIVA', curso: { codigo: 'ACAD-2D' } })
      const lleno = await api('post', '/matriculas', 'diego').send({ idCurso: 3 })
      expect(lleno.body.codigo).toBe('CUPO_LLENO')
      // El estudiante se entera de que está lleno, sin cifras.
      const visto = await api('get', '/cursos/codigo/ACAD-2D', 'diego')
      expect(visto.body.cupoLleno).toBe(true)
      expect(visto.body).not.toHaveProperty('capacidadMaxima')
    })

    it('no deja pasar el cupo con matrículas simultáneas', async () => {
      // S10-PRES: cupo 35. Se baja a 1 y se intentan 3 a la vez.
      await api('patch', '/cursos/4', 'admin').send({
        codigo: 'S10-PRES',
        nombre: 'Metrados y presupuestos con S10',
        nivel: 'INTERMEDIO',
        modalidad: 'MIXTO',
        duracionHoras: 36,
        capacidadMaxima: 1,
        notaAprobatoria: 13,
        fechaInicio: '2027-01-01',
        fechaFin: '2027-02-01',
        idPrograma: 2,
      })
      const rs = await Promise.all(
        ['ana', 'jorge', 'diego'].map((q) => api('post', '/matriculas', q).send({ idCurso: 4 })),
      )
      expect(rs.filter((r) => r.status === 201)).toHaveLength(1)
      expect(rs.filter((r) => r.body.codigo === 'CUPO_LLENO')).toHaveLength(2)
    })

    it('suspender exige el código enviado al correo del admin', async () => {
      const sinCodigo = await api('patch', '/matriculas/5/estado', 'admin').send({
        estado: 'SUSPENDIDA',
      })
      expect(sinCodigo.status).toBe(422)
      const envio = await api('post', '/verificaciones', 'admin').send({ accion: 'SUSPENDER' })
      expect(envio.body).toMatchObject({ expiraEnMinutos: 10, enviadoA: 'ad•••@escueladigital.pe' })
      const malo = await api('patch', '/matriculas/5/estado', 'admin').send({
        estado: 'SUSPENDIDA',
        codigo: envio.body.codigoSimulado === '000000' ? '111111' : '000000',
      })
      expect(malo.body.mensaje).toBe('El código de verificación no es correcto')
      const ok = await api('patch', '/matriculas/5/estado', 'admin').send({
        estado: 'SUSPENDIDA',
        codigo: envio.body.codigoSimulado,
      })
      expect(ok.status, JSON.stringify(ok.body)).toBe(200)
      expect(ok.body.estado).toBe('SUSPENDIDA')
      // El código ya se usó.
      const reuso = await api('patch', '/matriculas/5/estado', 'admin').send({
        estado: 'RETIRADA',
        codigo: envio.body.codigoSimulado,
      })
      expect(reuso.status).toBe(409) // SUSPENDIDA → RETIRADA no es una transición válida
      const reactivar = await api('patch', '/matriculas/5/estado', 'admin').send({
        estado: 'ACTIVA',
      })
      expect(reactivar.body.estado).toBe('ACTIVA')
    })

    it('matricula en bloque con resultado por estudiante', async () => {
      const r = await api('post', '/cursos/2/matriculas', 'admin').send({
        idsEstudiantes: [1, 2, 3],
      })
      expect(r.status).toBe(201)
      expect(r.body.map((x: { ok: boolean }) => x.ok)).toEqual([false, false, false])
      expect(r.body[1].mensaje).toContain('prerrequisito')
    })

    it('marca avance de lecciones del propio curso', async () => {
      const mods = await api('get', '/cursos/2/modulos', 'ana')
      const ultima = mods.body.at(-1).lecciones.at(-1)
      const r = await api('put', `/matriculas/4/progreso/${ultima.idLeccion}`, 'ana').send({
        completada: true,
      })
      expect(r.body.porcentajeAvance).toBeCloseTo(66.7, 1)
      const ajena = await api('put', '/matriculas/4/progreso/1', 'ana').send({ completada: true })
      expect(ajena.status).toBe(409)
      const otra = await api('put', '/matriculas/5/progreso/7', 'ana').send({ completada: true })
      expect(otra.status).toBe(404)
    })

    it('al finalizar calcula el resultado y emite el certificado verificable', async () => {
      const soloResp = await api('patch', '/matriculas/4/finalizar', 'temp').send({ notaFinal: 15 })
      expect(soloResp.status).toBe(403)
      const r = await api('patch', '/matriculas/4/finalizar', 'docente').send({ notaFinal: 15 })
      expect(r.body).toMatchObject({ estado: 'FINALIZADA', resultado: 'APROBADO', notaFinal: 15 })
      const mios = await api('get', '/mis-certificados', 'ana')
      const cert = mios.body.find((c: { idMatricula: number }) => c.idMatricula === 4)
      expect(cert).toMatchObject({
        estado: 'EMITIDO',
        tipoDocumento: 'DNI',
        numeroDocumento: '71234567',
      })
      const val = await api('get', `/certificados/validar/${cert.codigoValidacion.toLowerCase()}`)
      expect(val.body.curso).toBe('BIM 2: Coordinación y modelado estructural')
      // Corregir la nota a desaprobatoria anula el certificado.
      await api('patch', '/matriculas/4/finalizar', 'docente').send({ notaFinal: 8 })
      const anulado = await api('get', `/certificados/validar/${cert.codigoValidacion}`)
      expect(anulado.body.estado).toBe('ANULADO')
    })
  })

  describe('evaluaciones', () => {
    it('la alumna no ve las respuestas correctas ni los borradores', async () => {
      const r = await api('get', '/cursos/2/evaluaciones', 'diego')
      expect(r.body.map((e: { idEvaluacion: number }) => e.idEvaluacion)).toEqual([1, 3])
      expect(r.body[0].preguntas[0].alternativas[0]).not.toHaveProperty('esCorrecta')
      const doc = await api('get', '/evaluaciones/1', 'docente')
      expect(doc.body.preguntas[0].alternativas[0].esCorrecta).toBe(true)
      expect((await api('get', '/evaluaciones/2', 'diego')).status).toBe(404)
    })

    it('rinde, autocalifica y agota intentos', async () => {
      const i1 = await api('post', '/evaluaciones/1/intentos', 'diego')
      expect(i1.status, JSON.stringify(i1.body)).toBe(201)
      const id = i1.body.idIntento
      // Pedir de nuevo devuelve el mismo intento en curso.
      expect((await api('post', '/evaluaciones/1/intentos', 'diego')).body.idIntento).toBe(id)
      await api('put', `/intentos/${id}/respuestas/1`, 'diego').send({ idsAlternativas: [1] })
      await api('put', `/intentos/${id}/respuestas/2`, 'diego').send({ idsAlternativas: [4, 5] })
      await api('put', `/intentos/${id}/respuestas/3`, 'diego').send({ idsAlternativas: [9] })
      const ajena = await api('put', `/intentos/${id}/respuestas/1`, 'diego').send({
        idsAlternativas: [10],
      })
      expect(ajena.body.codigo).toBe('REFERENCIA_INVALIDA')
      const guardadas = await api('get', `/intentos/${id}/respuestas`, 'diego')
      expect(guardadas.body).toHaveLength(3)
      // Pregunta abierta en blanco: 0 puntos, así el intento queda calificado.
      const ent = await api('post', `/intentos/${id}/entregar`, 'diego')
      expect(ent.body).toMatchObject({ estado: 'CALIFICADO', puntajeObtenido: 10 })
      expect((await api('post', `/intentos/${id}/entregar`, 'diego')).status).toBe(409)
      // Diego ya tenía un intento entregado en los datos de ejemplo: este era el segundo de 2.
      expect(i1.body.numeroIntento).toBe(2)
      const i3 = await api('post', '/evaluaciones/1/intentos', 'diego')
      expect(i3.body.codigo).toBe('INTENTOS_AGOTADOS')
      const mis = await api('get', '/mis-intentos', 'diego')
      expect(mis.body).toHaveLength(2)
      expect(mis.body[0]).toMatchObject({
        evaluacion: 'Práctica calificada 1: Fundamentos',
        puntajeMaximo: 20,
      })
    })

    it('el docente califica la respuesta abierta pendiente', async () => {
      const pend = await api('get', '/por-calificar', 'docente')
      expect(pend.body).toHaveLength(1)
      expect(pend.body[0]).toMatchObject({ estudiante: 'Diego Fernández Poma', puntajeMaximo: 6 })
      const fuera = await api(
        'patch',
        `/respuestas/${pend.body[0].idRespuesta}/calificacion`,
        'docente',
      ).send({
        puntaje: 7,
      })
      expect(fuera.status).toBe(422)
      const r = await api(
        'patch',
        `/respuestas/${pend.body[0].idRespuesta}/calificacion`,
        'docente',
      ).send({
        puntaje: 5,
        observacion: 'Bien explicado',
      })
      expect(r.body).toMatchObject({ estado: 'CALIFICADO', puntajeObtenido: 15 })
      expect((await api('get', '/por-calificar', 'docente')).body).toHaveLength(0)
    })

    it('construye y publica una evaluación solo si los puntajes cuadran', async () => {
      const hoy = Date.now()
      const ev = await api('post', '/cursos/2/evaluaciones', 'docente').send({
        titulo: 'Cuestionario relámpago',
        tipo: 'CUESTIONARIO',
        fechaInicio: new Date(hoy - 3_600_000).toISOString(),
        fechaFin: new Date(hoy + 86_400_000).toISOString(),
        duracionMinutos: 10,
        puntajeMaximo: 20,
        notaMinima: 11,
        intentosPermitidos: 1,
      })
      expect(ev.status, JSON.stringify(ev.body)).toBe(201)
      const id = ev.body.idEvaluacion
      const p = await api('post', `/evaluaciones/${id}/preguntas`, 'docente').send({
        enunciado: '¿Revit es BIM?',
        tipo: 'OPCION_UNICA',
        puntaje: 10,
        alternativas: [
          { texto: 'Sí', esCorrecta: true },
          { texto: 'No', esCorrecta: false },
        ],
      })
      expect(p.body.preguntas).toHaveLength(1)
      const mal = await api('post', `/evaluaciones/${id}/publicar`, 'docente')
      expect(mal.body.mensaje).toBe('Los puntajes suman 10 y el máximo es 20')
      const idP = p.body.preguntas[0].idPregunta
      await api('patch', `/preguntas/${idP}`, 'docente').send({
        enunciado: '¿Revit es una herramienta BIM?',
        tipo: 'OPCION_UNICA',
        puntaje: 20,
        alternativas: [
          { texto: 'Sí', esCorrecta: true },
          { texto: 'No', esCorrecta: false },
        ],
      })
      const ok = await api('post', `/evaluaciones/${id}/publicar`, 'docente')
      expect(ok.body.estado).toBe('PUBLICADA')
      expect((await api('delete', `/preguntas/${idP}`, 'docente')).status).toBe(409)
    })
  })

  describe('contenido, sesiones, agenda y anuncios', () => {
    it('el docente arma y reordena el contenido', async () => {
      const mods = await api('post', '/cursos/2/modulos', 'docente').send({
        titulo: 'Módulo extra',
      })
      const nuevo = mods.body.at(-1)
      expect(nuevo.orden).toBe(4)
      const conLec = await api('post', `/modulos/${nuevo.idModulo}/lecciones`, 'docente').send({
        titulo: 'Video de cierre',
        tipo: 'VIDEO',
        urlContenido: 'https://example.com/v.mp4',
      })
      expect(conLec.body.at(-1).lecciones).toHaveLength(1)
      const xss = await api('post', `/modulos/${nuevo.idModulo}/lecciones`, 'docente').send({
        titulo: 'Enlace raro',
        tipo: 'ENLACE',
        urlContenido: 'javascript:alert(1)',
      })
      expect(xss.status).toBe(422)
      const ids = mods.body.map((m: { idModulo: number }) => m.idModulo).reverse()
      const orden = await api('patch', '/cursos/2/modulos/orden', 'docente').send({ ids })
      expect(orden.body[0].idModulo).toBe(nuevo.idModulo)
      expect(
        (await api('post', '/cursos/1/modulos', 'temp').send({ titulo: 'Ajeno' })).status,
      ).toBe(403)
    })

    it('oculta grabaciones no visibles al alumno', async () => {
      const ses = await api('get', '/cursos/2/sesiones', 'diego')
      expect(ses.body[0].urlGrabacion).toBe('https://example.com/grabacion-clase-1')
      const vis = await api('patch', '/sesiones/2/grabacion', 'docente').send({
        urlGrabacion: 'https://example.com/g2',
        grabacionVisible: false,
      })
      expect(vis.body.urlGrabacion).toBe('https://example.com/g2')
      const alumno = await api('get', '/cursos/2/sesiones', 'diego')
      expect(alumno.body[1].urlGrabacion).toBeNull()
    })

    it('arma la agenda del mes para docente y estudiante', async () => {
      const hoy = new Date()
      const desde = new Date(hoy.getTime() - 20 * 86_400_000).toISOString().slice(0, 10)
      const hasta = new Date(hoy.getTime() + 40 * 86_400_000).toISOString().slice(0, 10)
      const doc = await api('get', `/mi-agenda?desde=${desde}&hasta=${hasta}`, 'docente')
      expect(doc.body.filter((e: { tipo: string }) => e.tipo === 'CLASE')).toHaveLength(4)
      expect(doc.body.some((e: { idCurso: number; tipo: string }) => e.tipo === 'EVALUACION')).toBe(
        true,
      )
      const est = await api('get', `/mi-agenda?desde=${desde}&hasta=${hasta}`, 'diego')
      const pc1 = est.body.find(
        (e: { tipo: string; id: number }) => e.tipo === 'EVALUACION' && e.id === 1,
      )
      expect(pc1).toMatchObject({ intentosUsados: 2, disponible: false, porCalificar: null })
      expect(Date.parse(pc1.fechaEntrega)).toBeGreaterThan(Date.now() - 600_000)
      const pendiente = est.body.find(
        (e: { tipo: string; id: number }) => e.tipo === 'EVALUACION' && e.id === 3,
      )
      expect(pendiente).toMatchObject({ intentosUsados: 0, fechaEntrega: null })
      expect(
        est.body.some((e: { id: number; tipo: string }) => e.tipo === 'EVALUACION' && e.id === 2),
      ).toBe(false)
    })

    it('publica anuncios del curso', async () => {
      const r = await api('post', '/cursos/2/anuncios', 'admin').send({
        titulo: 'Feriado',
        contenido: 'No habrá clase el lunes.',
      })
      expect(r.status).toBe(201)
      expect(r.body.autor).toBe('Rosa Mendoza Huamán')
      const lista = await api('get', '/cursos/2/anuncios', 'diego')
      expect(lista.body[0].titulo).toBe('Feriado')
      expect(
        (await api('post', '/cursos/2/anuncios', 'diego').send({ titulo: 'x', contenido: 'y' }))
          .status,
      ).toBe(403)
    })
  })

  describe('administración', () => {
    it('crea docentes con su perfil y consulta RENIEC/SUNAT simulados', async () => {
      const reniec = await api('get', '/consultas/DNI/45678901')
      expect(reniec.body).toMatchObject({ fuente: 'RENIEC', nombres: 'Karina' })
      const sunat = await api('get', '/consultas/RUC20/20601234565')
      expect(sunat.body.razonSocial).toBe('CONSTRUCTORA ANDINA DEL CENTRO S.A.C.')
      expect((await api('get', '/consultas/RUC20/20601234566')).status).toBe(422)
      const r = await api('post', '/usuarios', 'admin').send({
        nombres: 'Karina',
        apellidos: 'Salazar Rivera',
        correo: 'karina.salazar@escueladigital.pe',
        rol: 'DOCENTE',
        idTipoDocumento: 1,
        numeroDocumento: '45678901',
        especialidad: 'Instalaciones MEP',
        password: 'Docente2026',
      })
      expect(r.status, JSON.stringify(r.body)).toBe(201)
      const docentes = await api('get', '/docentes', 'admin')
      expect(docentes.body.at(-1)).toMatchObject({
        nombreCompleto: 'Karina Salazar Rivera',
        especialidad: 'Instalaciones MEP',
      })
      // El documento repetido se avisa aunque el correo también lo esté.
      const repetido = await api('post', '/usuarios', 'admin').send({
        nombres: 'Karina',
        apellidos: 'Salazar Rivera',
        correo: 'karina.salazar@escueladigital.pe',
        rol: 'ESTUDIANTE',
        idTipoDocumento: 1,
        numeroDocumento: '45678901',
        password: 'Docente2026',
      })
      expect(repetido.status).toBe(409)
      expect(repetido.body.detalles).toHaveProperty('numeroDocumento')
    })

    it('inhabilita tipos de documento y bloquea cuentas al instante', async () => {
      await api('patch', '/tipos-documento/3', 'admin').send({ activo: false })
      const publicos = await api('get', '/tipos-documento')
      expect(publicos.body.map((t: { codigo: string }) => t.codigo)).not.toContain('PAS')
      const yo = await api('patch', '/usuarios/1/estado', 'admin').send({ estado: 'BLOQUEADO' })
      expect(yo.status).toBe(409)
      await api('patch', '/usuarios/7/estado', 'admin').send({ estado: 'BLOQUEADO' })
      expect((await api('get', '/auth/yo', 'diego')).status).toBe(401)
    })

    it('resume la operación para el panel', async () => {
      const r = await api('get', '/admin/resumen', 'admin')
      expect(r.body).toMatchObject({ docentes: 3, cursosBorrador: 2 })
      expect(r.body.porCurso).toHaveLength(6)
    })

    it('gestiona programas', async () => {
      const p = await api('post', '/programas', 'admin').send({ nombre: 'Gestión de proyectos' })
      expect(p.body).toMatchObject({ orden: 4, cursos: [] })
      expect(
        (await api('post', '/programas', 'admin').send({ nombre: 'gestión de proyectos' })).body
          .codigo,
      ).toBe('DUPLICADO')
      expect((await api('delete', '/programas/1', 'admin')).status).toBe(409)
      expect((await api('delete', `/programas/${p.body.idPrograma}`, 'admin')).body).toEqual({
        ok: true,
      })
    })
  })
})
