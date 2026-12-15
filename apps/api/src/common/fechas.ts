import { validacion } from './errores'

export const iso = (d: Date) => d.toISOString()
export const isoONulo = (d: Date | null | undefined) => (d ? d.toISOString() : null)
/** Convierte el texto ISO que envía el frontend en Date. */
export function aFecha(texto: string): Date {
  const d = new Date(texto)
  if (Number.isNaN(d.getTime())) throw validacion(`Fecha no válida: ${texto}`)
  return d
}
