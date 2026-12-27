/** La base guarda todo en UTC; la interfaz muestra la hora de Lima. */
export const ZONA_HORARIA = 'America/Lima'

const fechaFmt = new Intl.DateTimeFormat('es-PE', {
  timeZone: ZONA_HORARIA,
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})
const fechaHoraFmt = new Intl.DateTimeFormat('es-PE', {
  timeZone: ZONA_HORARIA,
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})
const horaFmt = new Intl.DateTimeFormat('es-PE', {
  timeZone: ZONA_HORARIA,
  hour: '2-digit',
  minute: '2-digit',
})

export function formatoFecha(iso: string | null | undefined): string {
  return iso ? fechaFmt.format(new Date(iso)) : '—'
}
/** Fecha sin hora (AAAA-MM-DD, columnas DATE): se muestra tal cual, sin moverla de zona horaria. */
export function formatoDia(dia: string | null | undefined): string {
  return dia ? formatoFecha(`${dia}T12:00:00Z`) : '—'
}
export function formatoFechaHora(iso: string | null | undefined): string {
  return iso ? fechaHoraFmt.format(new Date(iso)) : '—'
}
export function formatoHora(iso: string | null | undefined): string {
  return iso ? horaFmt.format(new Date(iso)) : '—'
}

/** Lima es UTC-5 todo el año (sin horario de verano). */
const OFFSET_LIMA_MIN = -5 * 60

/** Valor de un <input type="datetime-local"> (hora de Lima) a ISO UTC. */
export function localLimaAIso(valor: string): string {
  const [fecha, hora = '00:00'] = valor.split('T')
  const [y, m, d] = fecha!.split('-').map(Number)
  const [hh, mm] = hora.split(':').map(Number)
  const utc = Date.UTC(y!, m! - 1, d!, hh!, mm!) - OFFSET_LIMA_MIN * 60_000
  return new Date(utc).toISOString()
}

/** ISO UTC a valor para <input type="datetime-local"> en hora de Lima. */
export function isoALocalLima(iso: string): string {
  const d = new Date(new Date(iso).getTime() + OFFSET_LIMA_MIN * 60_000)
  return d.toISOString().slice(0, 16)
}

export function formatoDuracion(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = s % 60
  const mmss = `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
  return h > 0 ? `${h}:${mmss}` : mmss
}

/** Día en Lima (AAAA-MM-DD) de un instante ISO; sirve de clave en el calendario. */
export function diaLima(iso: string | Date): string {
  const t = typeof iso === 'string' ? new Date(iso).getTime() : iso.getTime()
  return new Date(t + OFFSET_LIMA_MIN * 60_000).toISOString().slice(0, 10)
}

/** Suma días a una clave AAAA-MM-DD (aritmética en UTC, sin efectos de zona horaria). */
export function sumarDias(dia: string, n: number): string {
  const [y, m, d] = dia.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1, d! + n)).toISOString().slice(0, 10)
}
