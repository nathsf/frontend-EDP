import { describe, expect, it } from 'vitest'
import { formatoDuracion, isoALocalLima, localLimaAIso } from './fechas'

describe('fechas en hora de Lima', () => {
  it('convierte la hora de Lima a UTC (+5 h)', () => {
    expect(localLimaAIso('2027-01-10T19:00')).toBe('2027-01-11T00:00:00.000Z')
  })
  it('hace el camino inverso', () => {
    expect(isoALocalLima('2027-01-11T00:00:00.000Z')).toBe('2027-01-10T19:00')
  })
  it('formatea la cuenta regresiva', () => {
    expect(formatoDuracion(125)).toBe('02:05')
    expect(formatoDuracion(3725)).toBe('1:02:05')
  })
})

describe('calendario', () => {
  it('usa el día de Lima, no el de UTC', async () => {
    const { diaLima, sumarDias } = await import('./fechas')
    expect(diaLima('2026-12-12T03:30:00Z')).toBe('2026-12-11')
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01')
    expect(sumarDias('2026-03-01', -1)).toBe('2026-02-28')
  })
})
