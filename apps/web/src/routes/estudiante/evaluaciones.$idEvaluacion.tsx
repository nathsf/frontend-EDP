import { type Evaluacion, type Intento, type RespuestaInput, etiqueta } from '@escuela/shared'
import { useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowLeftIcon } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { EstadoBadge } from '@/components/estado-badge'
import { Button } from '@/components/ui/button'
import { Checkbox, Textarea } from '@/components/ui/input'
import { Alert } from '@/components/ui/misc'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Temporizador } from '@/features/evaluaciones/components/temporizador'
import {
  evaluacionQuery,
  misIntentosEvaluacionQuery,
  respuestasIntentoQuery,
  useRendicion,
} from '@/features/evaluaciones/api'
import { mensajeDeError } from '@/lib/api-client'
import { formatoFechaHora } from '@/lib/fechas'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/estudiante/evaluaciones/$idEvaluacion')({
  params: {
    parse: (p) => ({ idEvaluacion: z.coerce.number().int().parse(p.idEvaluacion) }),
    stringify: (p) => ({ idEvaluacion: String(p.idEvaluacion) }),
  },
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(evaluacionQuery(params.idEvaluacion)),
  component: PaginaEvaluacion,
})

function PaginaEvaluacion() {
  const { idEvaluacion } = Route.useParams()
  const { data: ev } = useSuspenseQuery(evaluacionQuery(idEvaluacion))
  const { data: intentos = [] } = useQuery(misIntentosEvaluacionQuery(idEvaluacion))
  const { iniciar } = useRendicion()
  const enCurso = intentos.find((i) => i.estado === 'EN_CURSO')
  const usados = intentos.filter((i) => i.estado !== 'ANULADO').length
  const ahora = new Date()
  const abierta =
    ev.estado === 'PUBLICADA' && new Date(ev.fechaInicio) <= ahora && ahora <= new Date(ev.fechaFin)

  if (enCurso) return <Rendicion evaluacion={ev} intento={enCurso} />

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        to="/estudiante/cursos/$idCurso"
        params={{ idCurso: ev.idCurso }}
        search={{ tab: 'evaluaciones' }}
        className="inline-flex items-center gap-1.5 text-sm text-white/65 hover:text-white"
      >
        <ArrowLeftIcon className="size-4" /> Volver al curso
      </Link>
      <div className="marco mt-5 p-7 sm:p-9">
        <div className="flex items-center gap-2">
          <span className="text-sm text-white/55">{etiqueta(ev.tipo)}</span>
          <EstadoBadge estado={ev.estado} />
        </div>
        <h1 className="mt-2 text-2xl font-bold">{ev.titulo}</h1>
        {ev.descripcion && <p className="mt-2 text-white/75">{ev.descripcion}</p>}
        <dl className="mt-6 grid grid-cols-2 gap-4 border-y border-white/10 py-5 text-sm sm:grid-cols-4">
          {[
            ['Preguntas', ev.preguntas.length],
            ['Duración', ev.duracionMinutos ? `${ev.duracionMinutos} min` : 'Sin límite'],
            ['Puntaje', `${ev.puntajeMaximo} (mín. ${ev.notaMinima})`],
            ['Intentos', `${usados} de ${ev.intentosPermitidos}`],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-white/50">{k}</dt>
              <dd className="mt-0.5 font-display text-lg font-bold">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-sm text-white/80">
          Disponible del {formatoFechaHora(ev.fechaInicio)} al {formatoFechaHora(ev.fechaFin)}
        </p>
        <p className="mt-1 text-sm text-white/55">
          Tus respuestas se guardan solas. Si se acaba el tiempo, el intento se entrega
          automáticamente.
        </p>
        <div className="mt-6">
          {abierta && usados < ev.intentosPermitidos ? (
            <Button
              variant="solid"
              className="h-11 px-8"
              disabled={iniciar.isPending}
              onClick={() =>
                iniciar.mutate(idEvaluacion, { onError: (e) => toast.error(mensajeDeError(e)) })
              }
            >
              {usados ? 'Iniciar otro intento' : 'Iniciar evaluación'}
            </Button>
          ) : (
            <Alert>
              {!abierta
                ? 'La evaluación no está disponible en este momento.'
                : 'Ya usaste todos tus intentos.'}
            </Alert>
          )}
        </div>
      </div>

      {intentos.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-bold">Tus intentos</h2>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>Entregado</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Puntaje</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {intentos.map((i) => (
                <TableRow key={i.idIntento}>
                  <TableCell>{i.numeroIntento}</TableCell>
                  <TableCell>{formatoFechaHora(i.fechaEntrega)}</TableCell>
                  <TableCell>
                    <EstadoBadge estado={i.estado} />
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {i.puntajeObtenido !== null
                      ? `${i.puntajeObtenido} / ${ev.puntajeMaximo}`
                      : 'Por calificar'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      )}
    </div>
  )
}

function Rendicion({ evaluacion: ev, intento }: { evaluacion: Evaluacion; intento: Intento }) {
  const qc = useQueryClient()
  const { responder, entregar } = useRendicion()
  const { data: guardadas } = useQuery(respuestasIntentoQuery(intento.idIntento))
  const [respuestas, setRespuestas] = useState<Record<number, RespuestaInput>>({})
  const [actual, setActual] = useState(0)
  const timers = useRef<Record<number, ReturnType<typeof setTimeout>>>({})

  useEffect(() => {
    if (guardadas) setRespuestas(Object.fromEntries(guardadas.map((r) => [r.idPregunta, r])))
  }, [guardadas])

  const guardar = useCallback(
    (idPregunta: number, r: RespuestaInput, demora = 0) => {
      setRespuestas((prev) => ({ ...prev, [idPregunta]: r }))
      clearTimeout(timers.current[idPregunta])
      timers.current[idPregunta] = setTimeout(() => {
        responder.mutate(
          { idIntento: intento.idIntento, idPregunta, ...r },
          { onError: (e) => toast.error(mensajeDeError(e)) },
        )
      }, demora)
    },
    [intento.idIntento, responder],
  )

  const enviar = useCallback(async () => {
    // Asegura que se guarden las respuestas pendientes antes de entregar.
    await Promise.all(
      Object.entries(timers.current).map(async ([id, t]) => {
        clearTimeout(t)
        const r = respuestas[Number(id)]
        if (r)
          await responder.mutateAsync({
            idIntento: intento.idIntento,
            idPregunta: Number(id),
            ...r,
          })
      }),
    )
    timers.current = {}
    try {
      const res = await entregar.mutateAsync(intento.idIntento)
      qc.invalidateQueries({ queryKey: ['intentos'] })
      toast.success(
        res.estado === 'CALIFICADO'
          ? `Entregado. Obtuviste ${res.puntajeObtenido} de ${ev.puntajeMaximo}.`
          : 'Entregado. Tu docente calificará las preguntas abiertas.',
      )
    } catch (e) {
      toast.error(mensajeDeError(e))
    }
  }, [entregar, ev.puntajeMaximo, intento.idIntento, qc, responder, respuestas])

  const fin = useMemo(
    () =>
      ev.duracionMinutos
        ? Math.min(
            new Date(intento.fechaInicio).getTime() + ev.duracionMinutos * 60_000,
            new Date(ev.fechaFin).getTime(),
          )
        : null,
    [ev.duracionMinutos, ev.fechaFin, intento.fechaInicio],
  )
  const alTerminar = useCallback(() => {
    toast.warning('Se acabó el tiempo. Entregando tu intento…')
    void enviar()
  }, [enviar])

  const p = ev.preguntas[actual]!
  const r = respuestas[p.idPregunta] ?? {}
  const respondidas = ev.preguntas.filter((q) => {
    const x = respuestas[q.idPregunta]
    return (x?.idsAlternativas?.length ?? 0) > 0 || !!x?.textoRespuesta?.trim()
  }).length

  return (
    <div className="mx-auto max-w-4xl">
      <div className="sticky top-16 z-10 -mx-4 mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-white/8 bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div>
          <p className="text-xs text-white/50">Intento {intento.numeroIntento}</p>
          <h1 className="font-display font-bold">{ev.titulo}</h1>
        </div>
        <div className="flex items-center gap-3">
          {fin && <Temporizador fin={fin} alTerminar={alTerminar} />}
          <Button variant="solid" disabled={entregar.isPending} onClick={() => void enviar()}>
            Entregar
          </Button>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-[1fr_200px]">
        <section className="marco p-6 sm:p-8">
          <div className="flex items-center justify-between text-sm text-white/55">
            <span>
              Pregunta {actual + 1} de {ev.preguntas.length}
            </span>
            <span>
              {p.puntaje} {p.puntaje === 1 ? 'punto' : 'puntos'} · {etiqueta(p.tipo)}
            </span>
          </div>
          <h2 className="mt-4 text-lg leading-snug font-bold">{p.enunciado}</h2>

          <div className="mt-6 space-y-2.5">
            {p.tipo === 'ABIERTA' ? (
              <Textarea
                rows={7}
                value={r.textoRespuesta ?? ''}
                placeholder="Escribe tu respuesta"
                onChange={(e) => guardar(p.idPregunta, { textoRespuesta: e.target.value }, 800)}
              />
            ) : (
              p.alternativas.map((a) => {
                const marcada = r.idsAlternativas?.includes(a.idAlternativa) ?? false
                const multiple = p.tipo === 'OPCION_MULTIPLE'
                return (
                  <label
                    key={a.idAlternativa}
                    className={cn(
                      'flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 transition-colors',
                      marcada
                        ? 'border-primary bg-primary/8'
                        : 'border-white/14 hover:border-white/40',
                    )}
                  >
                    {multiple ? (
                      <Checkbox
                        checked={marcada}
                        onChange={() => {
                          const ids = new Set(r.idsAlternativas ?? [])
                          if (marcada) ids.delete(a.idAlternativa)
                          else ids.add(a.idAlternativa)
                          guardar(p.idPregunta, { idsAlternativas: [...ids] })
                        }}
                      />
                    ) : (
                      <input
                        type="radio"
                        name={`p-${p.idPregunta}`}
                        className="size-4 accent-[#2ec5c7]"
                        checked={marcada}
                        onChange={() =>
                          guardar(p.idPregunta, { idsAlternativas: [a.idAlternativa] })
                        }
                      />
                    )}
                    <span>{a.texto}</span>
                  </label>
                )
              })
            )}
            {p.tipo === 'OPCION_MULTIPLE' && (
              <p className="text-xs text-white/45">Puedes marcar más de una.</p>
            )}
          </div>

          <div className="mt-8 flex justify-between">
            <Button
              variant="outline"
              disabled={actual === 0}
              onClick={() => setActual((x) => x - 1)}
            >
              Anterior
            </Button>
            {actual < ev.preguntas.length - 1 ? (
              <Button onClick={() => setActual((x) => x + 1)}>Siguiente</Button>
            ) : (
              <Button variant="solid" onClick={() => void enviar()} disabled={entregar.isPending}>
                Entregar evaluación
              </Button>
            )}
          </div>
        </section>

        <aside className="h-fit rounded-xl border border-white/12 bg-card p-4">
          <p className="text-xs text-white/55">
            Respondidas {respondidas} de {ev.preguntas.length}
          </p>
          <div className="mt-3 grid grid-cols-5 gap-2">
            {ev.preguntas.map((q, i) => {
              const x = respuestas[q.idPregunta]
              const ok = (x?.idsAlternativas?.length ?? 0) > 0 || !!x?.textoRespuesta?.trim()
              return (
                <button
                  key={q.idPregunta}
                  onClick={() => setActual(i)}
                  aria-label={`Ir a la pregunta ${i + 1}`}
                  className={cn(
                    'grid aspect-square place-items-center rounded-md border text-sm font-medium tabular-nums',
                    i === actual
                      ? 'border-white text-white'
                      : ok
                        ? 'border-primary/60 bg-primary/10 text-primary'
                        : 'border-white/15 text-white/60',
                  )}
                >
                  {i + 1}
                </button>
              )
            })}
          </div>
          <p className="mt-4 text-xs text-white/40">
            {responder.isPending ? 'Guardando…' : 'Respuestas guardadas'}
          </p>
        </aside>
      </div>
    </div>
  )
}
