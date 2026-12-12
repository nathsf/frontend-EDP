import { etiqueta } from '@escuela/shared'
import { useQuery } from '@tanstack/react-query'
import { ExternalLinkIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/misc'
import { formatoFecha, formatoHora } from '@/lib/fechas'
import { misSesionesQuery } from '../api'

/** Lista de las próximas sesiones del usuario (estudiante o docente). */
export function ProximasClases({ limite = 4 }: { limite?: number }) {
  const { data, isPending } = useQuery(misSesionesQuery)
  if (isPending) return <Skeleton className="h-40" />
  const sesiones = data?.slice(0, limite) ?? []
  if (!sesiones.length) {
    return (
      <p className="rounded-xl border border-dashed border-white/15 p-5 text-sm text-muted-foreground">
        No tienes clases programadas.
      </p>
    )
  }
  return (
    <ul className="space-y-3">
      {sesiones.map((s) => {
        const enVivo = new Date(s.fechaInicio) <= new Date() && new Date() <= new Date(s.fechaFin)
        return (
          <li key={s.idSesion} className="rounded-xl border border-white/12 bg-card p-4">
            <div className="flex items-start gap-4">
              <div className="w-12 shrink-0 text-center">
                <p className="font-display text-xl leading-none font-bold">
                  {new Date(s.fechaInicio).toLocaleDateString('es-PE', {
                    day: '2-digit',
                    timeZone: 'America/Lima',
                  })}
                </p>
                <p className="mt-1 text-[11px] text-white/50 uppercase">
                  {new Date(s.fechaInicio).toLocaleDateString('es-PE', {
                    month: 'short',
                    timeZone: 'America/Lima',
                  })}
                </p>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm leading-snug font-medium">{s.titulo}</p>
                <p className="mt-0.5 truncate text-xs text-white/50">{s.curso}</p>
                <p className="mt-1 text-xs text-white/70">
                  {formatoHora(s.fechaInicio)} a {formatoHora(s.fechaFin)} ·{' '}
                  {etiqueta(s.plataforma)}
                </p>
              </div>
            </div>
            {enVivo && (
              <Button asChild size="sm" variant="solid" className="mt-3 w-full">
                <a href={s.enlace} target="_blank" rel="noreferrer">
                  Entrar a la clase <ExternalLinkIcon />
                </a>
              </Button>
            )}
          </li>
        )
      })}
      {data && data.length > limite && (
        <p className="text-xs text-muted-foreground">
          Y {data.length - limite} más desde el {formatoFecha(data[limite]!.fechaInicio)}.
        </p>
      )}
    </ul>
  )
}
