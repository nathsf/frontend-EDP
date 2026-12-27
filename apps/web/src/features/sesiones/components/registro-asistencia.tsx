import {
  type EstadoAsistencia,
  type RegistroAsistencia as Registro,
  etiqueta,
  resumirAsistencia,
} from '@escuela/shared'
import { useQuery } from '@tanstack/react-query'
import { CalendarCheckIcon, ClipboardListIcon, PercentIcon } from 'lucide-react'
import { useState } from 'react'
import { EstadoBadge } from '@/components/estado-badge'
import { Button } from '@/components/ui/button'
import { Alert, EmptyState, Progress, Skeleton, StatCard } from '@/components/ui/misc'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { mensajeDeError } from '@/lib/api-client'
import { formatoFecha, formatoHora } from '@/lib/fechas'
import { cn } from '@/lib/utils'
import { registroAsistenciaQuery } from '../api'
import { DialogAsistencia } from './dialog-asistencia'

const MARCAS: Record<EstadoAsistencia, { letra: string; clase: string }> = {
  PRESENTE: { letra: 'P', clase: 'border-success/50 text-success' },
  TARDANZA: { letra: 'T', clase: 'border-warning/50 text-warning' },
  AUSENTE: { letra: 'A', clase: 'border-destructive/60 text-destructive' },
  JUSTIFICADO: { letra: 'J', clase: 'border-white/30 text-white/80' },
}
const FIJA = 'sticky left-0 z-10 bg-card'

/** Registro del curso: qué clases faltan marcar y la asistencia de cada estudiante. */
export function RegistroAsistencia({ idCurso }: { idCurso: number }) {
  const { data, isPending, error } = useQuery(registroAsistenciaQuery(idCurso))
  const [abierta, setAbierta] = useState<Registro['sesiones'][number] | null>(null)

  if (isPending) return <Skeleton className="h-64" />
  if (error) return <Alert variant="destructive">{mensajeDeError(error)}</Alert>
  if (!data.sesiones.length) {
    return (
      <EmptyState
        title="Aún no hay clases dictadas"
        description="Podrás pasar lista cuando empiece la primera clase del curso."
      />
    )
  }

  const pendientes = data.sesiones.filter((s) => s.sinMarcar > 0)
  const general = resumirAsistencia(data.estudiantes.flatMap((e) => e.marcas.map((m) => m.estado)))

  return (
    <>
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Clases dictadas" value={data.sesiones.length} icon={CalendarCheckIcon} />
        <StatCard
          label="Asistencia del curso"
          value={general.porcentaje === null ? '—' : `${general.porcentaje}%`}
          icon={PercentIcon}
        />
        <StatCard
          label="Clases con lista pendiente"
          value={pendientes.length}
          icon={ClipboardListIcon}
        />
      </div>

      {pendientes.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 text-lg font-bold">Lista pendiente</h2>
          <ul className="space-y-3">
            {pendientes.map((s) => (
              <li
                key={s.idSesion}
                className="flex flex-col gap-3 rounded-xl border border-white/12 bg-card p-5 sm:flex-row sm:items-center"
              >
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold">{s.titulo}</h3>
                    <EstadoBadge estado={s.estado} />
                  </div>
                  <p className="mt-1 text-sm text-white/60">
                    {formatoFecha(s.fechaInicio)}, {formatoHora(s.fechaInicio)} a{' '}
                    {formatoHora(s.fechaFin)} ·{' '}
                    {s.sinMarcar === 1
                      ? 'falta marcar 1 estudiante'
                      : `faltan marcar ${s.sinMarcar} estudiantes`}
                  </p>
                </div>
                <Button onClick={() => setAbierta(s)}>Pasar lista</Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <h2 className="mb-1 text-lg font-bold">Registro por estudiante</h2>
      <p className="mb-3 text-sm text-muted-foreground">
        Haz clic en la fecha de una clase para ver o corregir su lista.
      </p>
      {!data.estudiantes.length ? (
        <EmptyState title="No hay estudiantes matriculados" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className={FIJA}>Estudiante</TableHead>
              {data.sesiones.map((s) => (
                <TableHead key={s.idSesion} className="px-1 text-center">
                  <button
                    type="button"
                    title={s.titulo}
                    aria-label={`Abrir asistencia de ${s.titulo}, ${formatoFecha(s.fechaInicio)}`}
                    className="rounded px-2 py-1 whitespace-nowrap text-primary underline-offset-4 hover:underline"
                    onClick={() => setAbierta(s)}
                  >
                    {formatoFecha(s.fechaInicio).replace(/[ -]\d{4}$/, '')}
                  </button>
                </TableHead>
              ))}
              <TableHead className="text-center">Faltas</TableHead>
              <TableHead className="min-w-36">Asistencia</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.estudiantes.map((e) => {
              const r = resumirAsistencia(e.marcas.map((m) => m.estado))
              return (
                <TableRow key={e.idMatricula}>
                  <TableCell className={cn(FIJA, 'min-w-36 font-medium')}>
                    {e.estudiante}
                    {e.estadoMatricula !== 'ACTIVA' && (
                      <EstadoBadge estado={e.estadoMatricula} className="ml-2" />
                    )}
                  </TableCell>
                  {data.sesiones.map((s) => {
                    const estado = e.marcas.find((m) => m.idSesion === s.idSesion)?.estado
                    return (
                      <TableCell key={s.idSesion} className="text-center">
                        {estado ? (
                          <span
                            title={etiqueta(estado)}
                            className={cn(
                              'inline-flex size-7 items-center justify-center rounded-md border text-xs font-bold',
                              MARCAS[estado].clase,
                            )}
                          >
                            <span aria-hidden>{MARCAS[estado].letra}</span>
                            <span className="sr-only">{etiqueta(estado)}</span>
                          </span>
                        ) : (
                          <span className="text-white/35" title="Sin marcar">
                            —
                          </span>
                        )}
                      </TableCell>
                    )
                  })}
                  <TableCell className="text-center tabular-nums">{r.ausentes}</TableCell>
                  <TableCell>
                    {r.porcentaje === null ? (
                      <span className="text-white/50">—</span>
                    ) : (
                      <div className="flex items-center gap-2">
                        <Progress value={r.porcentaje} className="w-20" />
                        <span className="font-display font-bold tabular-nums">{r.porcentaje}%</span>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        P presente · T tardanza · A ausente · J justificado. La tardanza cuenta como asistencia y la
        falta justificada no entra en el porcentaje.
      </p>

      {abierta && (
        <DialogAsistencia idCurso={idCurso} sesion={abierta} onClose={() => setAbierta(null)} />
      )}
    </>
  )
}
