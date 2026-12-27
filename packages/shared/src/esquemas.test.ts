import { describe, expect, it } from 'vitest'
import {
  TRANSICIONES_CURSO,
  grabacionFormSchema,
  preguntaFormSchema,
  puedePasarLista,
  puedeTransicionar,
  registroSchema,
  resumirAsistencia,
  sesionFormSchema,
  validarPuntajes,
} from './index'

describe('registroSchema', () => {
  const base = {
    nombres: 'Ana',
    apellidos: 'Quispe',
    correo: 'ana@correo.pe',
    password: 'clave1234',
    confirmarPassword: 'clave1234',
    idTipoDocumento: 1,
    numeroDocumento: '46789012',
  }

  it('acepta un registro con documento', () => {
    expect(registroSchema.safeParse(base).success).toBe(true)
  })

  it('no acepta un registro sin tipo de documento', () => {
    const r = registroSchema.safeParse({ ...base, idTipoDocumento: null })
    expect(r.success).toBe(false)
  })

  it('exige tipo y número de documento juntos', () => {
    const r = registroSchema.safeParse({ ...base, idTipoDocumento: 1, numeroDocumento: '' })
    expect(r.success).toBe(false)
  })

  it('rechaza contraseñas distintas', () => {
    const r = registroSchema.safeParse({ ...base, confirmarPassword: 'otra12345' })
    expect(r.success).toBe(false)
  })
})

describe('reglas de sesiones', () => {
  it('rechaza una sesión que termina antes de empezar', () => {
    const r = sesionFormSchema.safeParse({
      titulo: 'Clase 1',
      plataforma: 'JITSI',
      enlace: 'https://meet.jit.si/clase-1',
      fechaInicio: '2027-01-10T10:00',
      fechaFin: '2027-01-10T09:00',
    })
    expect(r.success).toBe(false)
  })

  it('no permite grabación visible sin URL', () => {
    expect(
      grabacionFormSchema.safeParse({ urlGrabacion: '', grabacionVisible: true }).success,
    ).toBe(false)
    expect(
      grabacionFormSchema.safeParse({ urlGrabacion: '', grabacionVisible: false }).success,
    ).toBe(true)
  })
})

describe('evaluaciones', () => {
  it('opción única exige exactamente una correcta', () => {
    const r = preguntaFormSchema.safeParse({
      enunciado: '¿Qué es BIM?',
      tipo: 'OPCION_UNICA',
      puntaje: 2,
      alternativas: [
        { texto: 'A', esCorrecta: true },
        { texto: 'B', esCorrecta: true },
      ],
    })
    expect(r.success).toBe(false)
  })

  it('valida que los puntajes sumen el máximo', () => {
    const p = {
      idPregunta: 1,
      enunciado: 'x',
      tipo: 'ABIERTA' as const,
      orden: 1,
      alternativas: [],
    }
    expect(validarPuntajes({ puntajeMaximo: 20, preguntas: [{ ...p, puntaje: 20 }] })).toBeNull()
    expect(validarPuntajes({ puntajeMaximo: 20, preguntas: [{ ...p, puntaje: 10 }] })).toMatch(
      /suman 10/,
    )
  })
})

describe('transiciones', () => {
  it('un curso FINALIZADO no puede volver a PUBLICADO', () => {
    expect(puedeTransicionar(TRANSICIONES_CURSO, 'FINALIZADO', 'PUBLICADO')).toBe(false)
    expect(puedeTransicionar(TRANSICIONES_CURSO, 'BORRADOR', 'PUBLICADO')).toBe(true)
  })
})

import { esRucValido } from './documentos'
describe('documentos', () => {
  it('valida el dígito verificador del RUC', () => {
    expect(esRucValido('20131312955')).toBe(true) // SUNAT
    expect(esRucValido('20131312954')).toBe(false)
    expect(esRucValido('12345678901')).toBe(false)
  })
})

describe('asistencia', () => {
  it('la tardanza cuenta como asistencia y la justificada no entra al porcentaje', () => {
    expect(resumirAsistencia(['PRESENTE', 'TARDANZA', 'AUSENTE', 'JUSTIFICADO'])).toEqual({
      presentes: 1,
      tardanzas: 1,
      ausentes: 1,
      justificados: 1,
      porcentaje: 67,
    })
    expect(resumirAsistencia(['JUSTIFICADO']).porcentaje).toBeNull()
  })

  it('se pasa lista desde que la clase empieza y nunca si se canceló', () => {
    const ahora = new Date('2026-12-10T15:00:00Z')
    const antes = '2026-12-10T14:00:00Z'
    const despues = '2026-12-10T16:00:00Z'
    expect(puedePasarLista({ estado: 'PROGRAMADA', fechaInicio: despues }, ahora)).toBe(false)
    expect(puedePasarLista({ estado: 'PROGRAMADA', fechaInicio: antes }, ahora)).toBe(true)
    expect(puedePasarLista({ estado: 'EN_CURSO', fechaInicio: despues }, ahora)).toBe(true)
    expect(puedePasarLista({ estado: 'CANCELADA', fechaInicio: antes }, ahora)).toBe(false)
  })
})
