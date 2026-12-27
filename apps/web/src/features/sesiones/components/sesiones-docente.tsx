import {
  type GrabacionFormInput,
  PLATAFORMAS_SESION,
  type Sesion,
  type SesionFormInput,
  etiqueta,
  grabacionFormSchema,
  puedePasarLista,
  sesionFormSchema,
} from '@escuela/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ClipboardCheckIcon, ExternalLinkIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { EstadoBadge } from '@/components/estado-badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Checkbox, Input, NativeSelect } from '@/components/ui/input'
import { EmptyState, Field, Skeleton } from '@/components/ui/misc'
import { mensajeDeError } from '@/lib/api-client'
import { formatoFecha, formatoHora, localLimaAIso } from '@/lib/fechas'
import { sesionesCursoQuery, useSesionesDocente } from '../api'
import { DialogAsistencia } from './dialog-asistencia'

export function SesionesDocente({ idCurso }: { idCurso: number }) {
  const { data: sesiones, isPending } = useQuery(sesionesCursoQuery(idCurso))
  const acciones = useSesionesDocente(idCurso)
  const [nueva, setNueva] = useState(false)
  const [asistencia, setAsistencia] = useState<Sesion | null>(null)
  const [grabacion, setGrabacion] = useState<Sesion | null>(null)
  const onError = (e: unknown) => toast.error(mensajeDeError(e))

  if (isPending) return <Skeleton className="h-48" />
  return (
    <div>
      <div className="mb-4 flex flex-wrap justify-end gap-2">
        <Button variant="outline" asChild>
          <Link to="/docente/asistencias" search={{ curso: idCurso }}>
            <ClipboardCheckIcon /> Ver registro de asistencia
          </Link>
        </Button>
        <Button onClick={() => setNueva(true)}>
          <PlusIcon /> Programar sesión
        </Button>
      </div>
      {!sesiones?.length ? (
        <EmptyState title="No hay sesiones programadas" />
      ) : (
        <ul className="space-y-3">
          {sesiones.map((s) => (
            <li key={s.idSesion} className="rounded-xl border border-white/12 bg-card p-5">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold">{s.titulo}</h3>
                    <EstadoBadge estado={s.estado} />
                    {s.urlGrabacion && (
                      <span className="text-xs text-white/50">
                        {s.grabacionVisible ? 'Grabación visible' : 'Grabación oculta'}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-white/60">
                    {formatoFecha(s.fechaInicio)}, {formatoHora(s.fechaInicio)} a{' '}
                    {formatoHora(s.fechaFin)} · {etiqueta(s.plataforma)} · {s.docente}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {s.estado === 'PROGRAMADA' && (
                    <>
                      <Button size="sm" variant="ghost" asChild>
                        <a href={s.enlace} target="_blank" rel="noreferrer">
                          Enlace <ExternalLinkIcon />
                        </a>
                      </Button>
                      <Button
                        size="sm"
                        onClick={() =>
                          acciones.cambiarEstado.mutate(
                            { idSesion: s.idSesion, estado: 'EN_CURSO' },
                            { onError },
                          )
                        }
                      >
                        Iniciar
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() =>
                          acciones.cambiarEstado.mutate(
                            { idSesion: s.idSesion, estado: 'CANCELADA' },
                            { onError },
                          )
                        }
                      >
                        Cancelar
                      </Button>
                    </>
                  )}
                  {s.estado === 'EN_CURSO' && (
                    <Button
                      size="sm"
                      onClick={() =>
                        acciones.cambiarEstado.mutate(
                          { idSesion: s.idSesion, estado: 'FINALIZADA' },
                          { onError },
                        )
                      }
                    >
                      Finalizar
                    </Button>
                  )}
                  {puedePasarLista(s) && (
                    <Button size="sm" variant="outline" onClick={() => setAsistencia(s)}>
                      Asistencia
                    </Button>
                  )}
                  {s.estado === 'FINALIZADA' && (
                    <Button size="sm" variant="outline" onClick={() => setGrabacion(s)}>
                      Grabación
                    </Button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {nueva && (
        <DialogNuevaSesion
          onClose={() => setNueva(false)}
          onSubmit={async (d) => {
            await acciones.crear.mutateAsync({
              ...d,
              fechaInicio: localLimaAIso(d.fechaInicio),
              fechaFin: localLimaAIso(d.fechaFin),
            })
            toast.success('Sesión programada')
            setNueva(false)
          }}
        />
      )}
      {asistencia && (
        <DialogAsistencia
          idCurso={idCurso}
          sesion={asistencia}
          onClose={() => setAsistencia(null)}
        />
      )}
      {grabacion && (
        <DialogGrabacion
          sesion={grabacion}
          onClose={() => setGrabacion(null)}
          onSubmit={async (d) => {
            await acciones.guardarGrabacion.mutateAsync({ idSesion: grabacion.idSesion, ...d })
            toast.success('Grabación guardada')
            setGrabacion(null)
          }}
        />
      )}
    </div>
  )
}

function DialogNuevaSesion({
  onClose,
  onSubmit,
}: {
  onClose: () => void
  onSubmit: (d: SesionFormInput) => Promise<void>
}) {
  const form = useForm<SesionFormInput>({
    resolver: zodResolver(sesionFormSchema),
    defaultValues: { titulo: '', plataforma: 'JITSI', enlace: '', fechaInicio: '', fechaFin: '' },
  })
  const { errors } = form.formState
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Programar sesión en vivo</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={form.handleSubmit((d) =>
            onSubmit(d).catch((e) => toast.error(mensajeDeError(e))),
          )}
        >
          <Field label="Título" htmlFor="titulo" error={errors.titulo?.message}>
            <Input id="titulo" autoFocus {...form.register('titulo')} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-[150px_1fr]">
            <Field label="Plataforma" htmlFor="plataforma">
              <NativeSelect id="plataforma" {...form.register('plataforma')}>
                {PLATAFORMAS_SESION.map((p) => (
                  <option key={p} value={p}>
                    {etiqueta(p)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Enlace" htmlFor="enlace" error={errors.enlace?.message}>
              <Input
                id="enlace"
                type="url"
                placeholder="https://meet.jit.si/…"
                {...form.register('enlace')}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Inicio (hora de Lima)"
              htmlFor="inicio"
              error={errors.fechaInicio?.message}
            >
              <Input id="inicio" type="datetime-local" {...form.register('fechaInicio')} />
            </Field>
            <Field label="Fin" htmlFor="fin" error={errors.fechaFin?.message}>
              <Input id="fin" type="datetime-local" {...form.register('fechaFin')} />
            </Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="solid" disabled={form.formState.isSubmitting}>
              Programar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function DialogGrabacion({
  sesion,
  onClose,
  onSubmit,
}: {
  sesion: Sesion
  onClose: () => void
  onSubmit: (d: GrabacionFormInput) => Promise<void>
}) {
  const form = useForm<GrabacionFormInput>({
    resolver: zodResolver(grabacionFormSchema),
    defaultValues: {
      urlGrabacion: sesion.urlGrabacion ?? '',
      grabacionVisible: sesion.grabacionVisible,
    },
  })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Grabación de la sesión</DialogTitle>
          <p className="text-sm text-muted-foreground">{sesion.titulo}</p>
        </DialogHeader>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={form.handleSubmit((d) =>
            onSubmit(d).catch((e) => toast.error(mensajeDeError(e))),
          )}
        >
          <Field
            label="URL de la grabación"
            htmlFor="url"
            error={form.formState.errors.urlGrabacion?.message}
          >
            <Input id="url" type="url" placeholder="https://" {...form.register('urlGrabacion')} />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox {...form.register('grabacionVisible')} /> Visible para los estudiantes
          </label>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="solid" disabled={form.formState.isSubmitting}>
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
