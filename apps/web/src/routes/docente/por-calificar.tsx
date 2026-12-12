import type { RespuestaPorCalificar } from '@escuela/shared'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { EmptyState, PageHeader, Skeleton } from '@/components/ui/misc'
import { porCalificarQuery, useCalificar } from '@/features/evaluaciones/api'
import { mensajeDeError } from '@/lib/api-client'
import { formatoFechaHora } from '@/lib/fechas'

export const Route = createFileRoute('/docente/por-calificar')({ component: PorCalificar })

function PorCalificar() {
  const { data, isPending } = useQuery(porCalificarQuery)
  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Por calificar"
        description="Respuestas abiertas y tareas que esperan tu puntaje."
      />
      {isPending ? (
        <Skeleton className="h-48" />
      ) : !data?.length ? (
        <EmptyState title="Estás al día" description="No hay respuestas pendientes de calificar." />
      ) : (
        <ul className="space-y-4">
          {data.map((r) => (
            <TarjetaRespuesta key={r.idRespuesta} r={r} />
          ))}
        </ul>
      )}
    </div>
  )
}

function TarjetaRespuesta({ r }: { r: RespuestaPorCalificar }) {
  const calificar = useCalificar()
  const [puntaje, setPuntaje] = useState('')
  const [observacion, setObservacion] = useState('')
  return (
    <li className="rounded-xl border border-white/12 bg-card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-white/50">
        <span>
          {r.curso} · {r.evaluacion}
        </span>
        <span>
          {r.estudiante} · {formatoFechaHora(r.fechaEntrega)}
        </span>
      </div>
      <p className="mt-3 font-medium">{r.enunciado}</p>
      <blockquote className="mt-3 border-l-2 border-primary/60 pl-4 text-sm leading-relaxed whitespace-pre-line text-white/85">
        {r.textoRespuesta || <span className="text-white/40">Sin respuesta</span>}
      </blockquote>
      <form
        className="mt-4 grid gap-3 sm:grid-cols-[140px_1fr_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault()
          const n = Number(puntaje)
          if (puntaje === '' || Number.isNaN(n) || n < 0 || n > r.puntajeMaximo) {
            toast.error(`El puntaje va de 0 a ${r.puntajeMaximo}`)
            return
          }
          calificar.mutate(
            { idRespuesta: r.idRespuesta, puntaje: n, observacion: observacion || undefined },
            {
              onSuccess: () => toast.success('Calificación guardada'),
              onError: (er) => toast.error(mensajeDeError(er)),
            },
          )
        }}
      >
        <label className="grid gap-1.5 text-sm">
          <span>Puntaje (máx. {r.puntajeMaximo})</span>
          <Input
            type="number"
            step="0.5"
            min={0}
            max={r.puntajeMaximo}
            value={puntaje}
            onChange={(e) => setPuntaje(e.target.value)}
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span>Observación (opcional)</span>
          <Textarea
            rows={1}
            className="min-h-9"
            value={observacion}
            onChange={(e) => setObservacion(e.target.value)}
          />
        </label>
        <Button type="submit" variant="solid" disabled={calificar.isPending}>
          Calificar
        </Button>
      </form>
    </li>
  )
}
