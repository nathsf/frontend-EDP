import {
  type Pregunta,
  type PreguntaFormInput,
  TIPOS_PREGUNTA,
  etiqueta,
  preguntaFormSchema,
  validarPuntajes,
} from '@escuela/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowLeftIcon, CheckIcon, PencilIcon, PlusIcon, Trash2Icon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { EstadoBadge } from '@/components/estado-badge'
import { Button } from '@/components/ui/button'
import { Checkbox, Input, NativeSelect, Textarea } from '@/components/ui/input'
import { Alert, Field } from '@/components/ui/misc'
import { evaluacionQuery, useConstructorEvaluaciones } from '@/features/evaluaciones/api'
import { mensajeDeError } from '@/lib/api-client'
import { formatoFechaHora } from '@/lib/fechas'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/docente/evaluaciones/$idEvaluacion')({
  params: {
    parse: (p) => ({ idEvaluacion: z.coerce.number().int().parse(p.idEvaluacion) }),
    stringify: (p) => ({ idEvaluacion: String(p.idEvaluacion) }),
  },
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(evaluacionQuery(params.idEvaluacion)),
  component: Constructor,
})

function Constructor() {
  const { idEvaluacion } = Route.useParams()
  const { data: ev } = useSuspenseQuery(evaluacionQuery(idEvaluacion))
  const acc = useConstructorEvaluaciones(ev.idCurso)
  const borrador = ev.estado === 'BORRADOR'
  const suma = ev.preguntas.reduce((s, p) => s + p.puntaje, 0)
  const errorPuntajes = validarPuntajes(ev)
  const onError = (e: unknown) => toast.error(mensajeDeError(e))
  const [editando, setEditando] = useState<number | null>(null)

  return (
    <div className="mx-auto max-w-4xl">
      <Link
        to="/docente/cursos/$idCurso"
        params={{ idCurso: ev.idCurso }}
        search={{ tab: 'evaluaciones' }}
        className="inline-flex items-center gap-1.5 text-sm text-white/65 hover:text-white"
      >
        <ArrowLeftIcon className="size-4" /> Evaluaciones del curso
      </Link>

      <header className="mt-4 mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-sm text-white/55">
            {etiqueta(ev.tipo)} <EstadoBadge estado={ev.estado} />
          </div>
          <h1 className="mt-2 text-2xl font-bold">{ev.titulo}</h1>
          <p className="mt-1 text-sm text-white/55">
            {formatoFechaHora(ev.fechaInicio)} al {formatoFechaHora(ev.fechaFin)} ·{' '}
            {ev.duracionMinutos ? `${ev.duracionMinutos} min` : 'sin límite'} ·{' '}
            {ev.intentosPermitidos} intento(s) · mínimo {ev.notaMinima}
          </p>
        </div>
        <div className="flex gap-2">
          {borrador && (
            <Button
              variant="solid"
              disabled={!!errorPuntajes || acc.publicar.isPending}
              onClick={() =>
                acc.publicar.mutate(ev.idEvaluacion, {
                  onSuccess: () => toast.success('Evaluación publicada'),
                  onError,
                })
              }
            >
              Publicar
            </Button>
          )}
          {ev.estado === 'PUBLICADA' && (
            <Button
              variant="outline"
              onClick={() => acc.cerrar.mutate(ev.idEvaluacion, { onError })}
            >
              Cerrar evaluación
            </Button>
          )}
        </div>
      </header>

      <div
        className={cn(
          'mb-6 flex items-center justify-between rounded-xl border px-4 py-3 text-sm',
          errorPuntajes ? 'border-warning/40' : 'border-success/40',
        )}
      >
        <span className={errorPuntajes ? 'text-warning' : 'text-success'}>
          {errorPuntajes ?? 'Los puntajes suman el máximo. Lista para publicar.'}
        </span>
        <span className="font-display font-bold tabular-nums">
          {suma} / {ev.puntajeMaximo}
        </span>
      </div>

      <ol className="space-y-4">
        {ev.preguntas.map((p, i) =>
          editando === p.idPregunta ? (
            <li key={p.idPregunta}>
              <FormPregunta
                pregunta={p}
                numero={i + 1}
                restante={Math.max(0, ev.puntajeMaximo - suma + p.puntaje)}
                onCancel={() => setEditando(null)}
                onSubmit={async (d) => {
                  await acc.editarPregunta.mutateAsync({ idPregunta: p.idPregunta, ...d })
                  setEditando(null)
                }}
              />
            </li>
          ) : (
            <li key={p.idPregunta} className="rounded-xl border border-white/12 bg-card p-5">
              <div className="flex items-start gap-3">
                <span className="font-display text-sm font-bold text-primary">{i + 1}.</span>
                <div className="flex-1">
                  <p className="font-medium">{p.enunciado}</p>
                  <p className="mt-1 text-xs text-white/45">
                    {etiqueta(p.tipo)} · {p.puntaje} pts
                  </p>
                  {p.alternativas.length > 0 && (
                    <ul className="mt-3 space-y-1.5">
                      {p.alternativas.map((a) => (
                        <li
                          key={a.idAlternativa}
                          className={cn(
                            'flex items-center gap-2 text-sm',
                            a.esCorrecta ? 'text-success' : 'text-white/70',
                          )}
                        >
                          {a.esCorrecta ? (
                            <CheckIcon className="size-4" />
                          ) : (
                            <XIcon className="size-4 text-white/25" />
                          )}
                          {a.texto}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {borrador && (
                  <div className="flex">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Editar pregunta"
                      onClick={() => setEditando(p.idPregunta)}
                    >
                      <PencilIcon />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Eliminar pregunta"
                      onClick={() => acc.eliminarPregunta.mutate(p.idPregunta, { onError })}
                    >
                      <Trash2Icon />
                    </Button>
                  </div>
                )}
              </div>
            </li>
          ),
        )}
      </ol>

      {borrador ? (
        <FormPregunta
          key={ev.preguntas.length}
          onSubmit={(d) => acc.agregarPregunta.mutateAsync({ idEvaluacion: ev.idEvaluacion, ...d })}
          restante={Math.max(0, ev.puntajeMaximo - suma)}
        />
      ) : (
        <Alert className="mt-6">
          Las evaluaciones publicadas no se editan para no afectar los intentos ya rendidos.
        </Alert>
      )}
    </div>
  )
}

/** Formulario para agregar una pregunta o, si recibe `pregunta`, editarla en su lugar. */
function FormPregunta({
  onSubmit,
  restante,
  pregunta,
  numero,
  onCancel,
}: {
  onSubmit: (d: PreguntaFormInput) => Promise<unknown>
  restante: number
  pregunta?: Pregunta
  numero?: number
  onCancel?: () => void
}) {
  const form = useForm<PreguntaFormInput>({
    resolver: zodResolver(preguntaFormSchema),
    defaultValues: pregunta
      ? {
          enunciado: pregunta.enunciado,
          tipo: pregunta.tipo,
          puntaje: pregunta.puntaje,
          alternativas: pregunta.alternativas.map((a) => ({
            texto: a.texto,
            esCorrecta: a.esCorrecta,
          })),
        }
      : {
          enunciado: '',
          tipo: 'OPCION_UNICA',
          puntaje: restante || 1,
          alternativas: [
            { texto: '', esCorrecta: true },
            { texto: '', esCorrecta: false },
          ],
        },
  })
  const alts = useFieldArray({ control: form.control, name: 'alternativas' })
  const tipo = form.watch('tipo')
  const { errors } = form.formState

  return (
    <form
      noValidate
      className={cn('marco grid gap-4 p-6', pregunta ? 'border-primary/60' : 'mt-8')}
      onSubmit={form.handleSubmit(async (d) => {
        try {
          await onSubmit(d)
          toast.success(pregunta ? 'Pregunta actualizada' : 'Pregunta agregada')
          if (pregunta) return
          form.reset({
            enunciado: '',
            tipo: d.tipo,
            puntaje: 1,
            alternativas: [
              { texto: '', esCorrecta: true },
              { texto: '', esCorrecta: false },
            ],
          })
        } catch (e) {
          toast.error(mensajeDeError(e))
        }
      })}
    >
      <h2 className="font-bold">{pregunta ? `Editar pregunta ${numero}` : 'Agregar pregunta'}</h2>
      <Field label="Enunciado" htmlFor="enunciado" error={errors.enunciado?.message}>
        <Textarea id="enunciado" rows={2} {...form.register('enunciado')} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tipo" htmlFor="tipo">
          <NativeSelect id="tipo" {...form.register('tipo')}>
            {TIPOS_PREGUNTA.map((t) => (
              <option key={t} value={t}>
                {etiqueta(t)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field
          label="Puntaje"
          htmlFor="puntaje"
          error={errors.puntaje?.message}
          hint={`Quedan ${restante} puntos por asignar`}
        >
          <Input
            id="puntaje"
            type="number"
            step="0.5"
            min={0.5}
            {...form.register('puntaje', { valueAsNumber: true })}
          />
        </Field>
      </div>
      {tipo !== 'ABIERTA' && (
        <div className="grid gap-2">
          <p className="text-sm font-medium">Alternativas</p>
          <p className="text-xs text-white/45">
            Marca {tipo === 'OPCION_UNICA' ? 'la correcta' : 'todas las correctas'}.
          </p>
          {alts.fields.map((f, i) => (
            <div key={f.id} className="flex items-center gap-2">
              {tipo === 'OPCION_UNICA' ? (
                <input
                  type="radio"
                  aria-label={`Alternativa ${i + 1} correcta`}
                  className="size-4 accent-[#2ec5c7]"
                  checked={form.watch(`alternativas.${i}.esCorrecta`)}
                  onChange={() =>
                    alts.fields.forEach((_, j) =>
                      form.setValue(`alternativas.${j}.esCorrecta`, j === i),
                    )
                  }
                />
              ) : (
                <Checkbox
                  aria-label={`Alternativa ${i + 1} correcta`}
                  {...form.register(`alternativas.${i}.esCorrecta`)}
                />
              )}
              <Input
                placeholder={`Alternativa ${i + 1}`}
                {...form.register(`alternativas.${i}.texto`)}
              />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="Quitar alternativa"
                disabled={alts.fields.length <= 2}
                onClick={() => alts.remove(i)}
              >
                <XIcon />
              </Button>
            </div>
          ))}
          {errors.alternativas?.message && (
            <p className="text-xs text-destructive">{errors.alternativas.message}</p>
          )}
          {errors.alternativas?.root?.message && (
            <p className="text-xs text-destructive">{errors.alternativas.root.message}</p>
          )}
          <div>
            <Button
              type="button"
              variant="link"
              size="sm"
              className="px-0"
              onClick={() => alts.append({ texto: '', esCorrecta: false })}
            >
              <PlusIcon /> Agregar alternativa
            </Button>
          </div>
        </div>
      )}
      <div className="flex gap-2">
        <Button type="submit" variant="solid" disabled={form.formState.isSubmitting}>
          {pregunta ? 'Guardar cambios' : 'Guardar pregunta'}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancelar
          </Button>
        )}
      </div>
    </form>
  )
}
