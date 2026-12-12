import {
  type LeccionFormInput,
  type Modulo,
  type ModuloFormInput,
  TIPOS_LECCION,
  etiqueta,
  leccionFormSchema,
  moduloFormSchema,
} from '@escuela/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDownIcon,
  ArrowUpIcon,
  GripVerticalIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input, NativeSelect, Textarea } from '@/components/ui/input'
import { EmptyState, Field, Skeleton } from '@/components/ui/misc'
import { mensajeDeError } from '@/lib/api-client'
import { cn } from '@/lib/utils'
import { modulosQuery, useEditorContenido } from '../api'

function mover<T>(lista: T[], desde: number, hasta: number): T[] {
  const copia = [...lista]
  const [x] = copia.splice(desde, 1)
  copia.splice(hasta, 0, x!)
  return copia
}

/** Editor de módulos y lecciones: crear, eliminar y reordenar (arrastrando o con flechas). */
export function EditorContenido({ idCurso }: { idCurso: number }) {
  const { data: modulos, isPending } = useQuery(modulosQuery(idCurso))
  const ed = useEditorContenido(idCurso)
  const [dialogModulo, setDialogModulo] = useState<{ modulo?: Modulo } | null>(null)
  const [dialogLeccion, setDialogLeccion] = useState<Modulo | null>(null)
  const [arrastrando, setArrastrando] = useState<{
    tipo: 'modulo' | 'leccion'
    idModulo: number
    indice: number
  } | null>(null)
  const onError = (e: unknown) => toast.error(mensajeDeError(e))

  if (isPending) return <Skeleton className="h-64" />

  const ordenarModulos = (desde: number, hasta: number) => {
    if (!modulos || hasta < 0 || hasta >= modulos.length || desde === hasta) return
    ed.ordenarModulos.mutate(
      mover(modulos, desde, hasta).map((m) => m.idModulo),
      { onError },
    )
  }
  const ordenarLecciones = (m: Modulo, desde: number, hasta: number) => {
    if (hasta < 0 || hasta >= m.lecciones.length || desde === hasta) return
    ed.ordenarLecciones.mutate(
      { idModulo: m.idModulo, ids: mover(m.lecciones, desde, hasta).map((l) => l.idLeccion) },
      { onError },
    )
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-sm text-white/55">
          Arrastra los módulos y lecciones para cambiar su orden.
        </p>
        <Button onClick={() => setDialogModulo({})}>
          <PlusIcon /> Nuevo módulo
        </Button>
      </div>

      {!modulos?.length ? (
        <EmptyState
          title="El curso aún no tiene módulos"
          description="Crea el primer módulo y agrégale lecciones."
        />
      ) : (
        <ol className="space-y-4">
          {modulos.map((m, i) => (
            <li
              key={m.idModulo}
              draggable
              onDragStart={(e) => {
                e.stopPropagation()
                setArrastrando({ tipo: 'modulo', idModulo: m.idModulo, indice: i })
              }}
              onDragOver={(e) => arrastrando?.tipo === 'modulo' && e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                if (arrastrando?.tipo === 'modulo') ordenarModulos(arrastrando.indice, i)
                setArrastrando(null)
              }}
              onDragEnd={() => setArrastrando(null)}
              className={cn(
                'rounded-xl border border-white/14 bg-card',
                arrastrando?.tipo === 'modulo' &&
                  arrastrando.idModulo === m.idModulo &&
                  'opacity-50',
              )}
            >
              <div className="flex items-center gap-2 border-b border-white/8 px-3 py-3">
                <GripVerticalIcon className="size-4 cursor-grab text-white/30" aria-hidden />
                <span className="font-display text-xs font-bold text-primary">M{m.orden}</span>
                <h3 className="flex-1 font-bold">{m.titulo}</h3>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Subir módulo"
                  disabled={i === 0}
                  onClick={() => ordenarModulos(i, i - 1)}
                >
                  <ArrowUpIcon />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Bajar módulo"
                  disabled={i === modulos.length - 1}
                  onClick={() => ordenarModulos(i, i + 1)}
                >
                  <ArrowDownIcon />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Editar módulo"
                  onClick={() => setDialogModulo({ modulo: m })}
                >
                  <PencilIcon />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Eliminar módulo"
                  onClick={() =>
                    ed.eliminarModulo.mutate(m.idModulo, {
                      onError,
                      onSuccess: () => toast.success('Módulo eliminado'),
                    })
                  }
                >
                  <Trash2Icon />
                </Button>
              </div>
              <ul className="py-1">
                {m.lecciones.map((l, j) => (
                  <li
                    key={l.idLeccion}
                    draggable
                    onDragStart={(e) => {
                      e.stopPropagation()
                      setArrastrando({ tipo: 'leccion', idModulo: m.idModulo, indice: j })
                    }}
                    onDragOver={(e) => {
                      if (arrastrando?.tipo === 'leccion' && arrastrando.idModulo === m.idModulo) {
                        e.preventDefault()
                        e.stopPropagation()
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      if (arrastrando?.tipo === 'leccion' && arrastrando.idModulo === m.idModulo)
                        ordenarLecciones(m, arrastrando.indice, j)
                      setArrastrando(null)
                    }}
                    className="group flex items-center gap-2 px-3 py-2 text-sm hover:bg-white/[0.03]"
                  >
                    <GripVerticalIcon className="size-4 cursor-grab text-white/25" aria-hidden />
                    <span className="w-8 text-xs text-white/40 tabular-nums">
                      {m.orden}.{l.orden}
                    </span>
                    <span className="flex-1">{l.titulo}</span>
                    <span className="hidden text-xs text-white/45 sm:inline">
                      {etiqueta(l.tipo)}
                      {l.duracionMinutos ? ` · ${l.duracionMinutos} min` : ''}
                    </span>
                    <div className="flex opacity-60 group-hover:opacity-100">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-7"
                        aria-label="Subir lección"
                        disabled={j === 0}
                        onClick={() => ordenarLecciones(m, j, j - 1)}
                      >
                        <ArrowUpIcon />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-7"
                        aria-label="Bajar lección"
                        disabled={j === m.lecciones.length - 1}
                        onClick={() => ordenarLecciones(m, j, j + 1)}
                      >
                        <ArrowDownIcon />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-7"
                        aria-label="Eliminar lección"
                        onClick={() => ed.eliminarLeccion.mutate(l.idLeccion, { onError })}
                      >
                        <Trash2Icon />
                      </Button>
                    </div>
                  </li>
                ))}
                <li className="px-3 py-2">
                  <Button
                    variant="link"
                    size="sm"
                    className="h-auto px-0"
                    onClick={() => setDialogLeccion(m)}
                  >
                    <PlusIcon /> Agregar lección
                  </Button>
                </li>
              </ul>
            </li>
          ))}
        </ol>
      )}

      {dialogModulo && (
        <DialogModulo
          modulo={dialogModulo.modulo}
          onClose={() => setDialogModulo(null)}
          onSubmit={async (d) => {
            if (dialogModulo.modulo)
              await ed.editarModulo.mutateAsync({ idModulo: dialogModulo.modulo.idModulo, ...d })
            else await ed.crearModulo.mutateAsync(d)
            setDialogModulo(null)
          }}
        />
      )}
      {dialogLeccion && (
        <DialogLeccion
          modulo={dialogLeccion}
          onClose={() => setDialogLeccion(null)}
          onSubmit={async (d) => {
            await ed.crearLeccion.mutateAsync({ idModulo: dialogLeccion.idModulo, ...d })
            setDialogLeccion(null)
            toast.success('Lección agregada')
          }}
        />
      )}
    </div>
  )
}

function DialogModulo({
  modulo,
  onClose,
  onSubmit,
}: {
  modulo?: Modulo
  onClose: () => void
  onSubmit: (d: ModuloFormInput) => Promise<void>
}) {
  const form = useForm<ModuloFormInput>({
    resolver: zodResolver(moduloFormSchema),
    defaultValues: { titulo: modulo?.titulo ?? '', descripcion: modulo?.descripcion ?? '' },
  })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{modulo ? 'Editar módulo' : 'Nuevo módulo'}</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={form.handleSubmit((d) =>
            onSubmit(d).catch((e) => toast.error(mensajeDeError(e))),
          )}
          noValidate
        >
          <Field label="Título" htmlFor="titulo" error={form.formState.errors.titulo?.message}>
            <Input id="titulo" autoFocus {...form.register('titulo')} />
          </Field>
          <Field label="Descripción (opcional)" htmlFor="descripcion">
            <Textarea id="descripcion" rows={3} {...form.register('descripcion')} />
          </Field>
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

function DialogLeccion({
  modulo,
  onClose,
  onSubmit,
}: {
  modulo: Modulo
  onClose: () => void
  onSubmit: (d: LeccionFormInput) => Promise<void>
}) {
  const form = useForm<LeccionFormInput>({
    resolver: zodResolver(leccionFormSchema),
    defaultValues: { titulo: '', tipo: 'VIDEO', contenido: '', urlContenido: '' },
  })
  const tipo = form.watch('tipo')
  const { errors } = form.formState
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nueva lección</DialogTitle>
          <p className="text-sm text-muted-foreground">En el módulo «{modulo.titulo}»</p>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={form.handleSubmit((d) =>
            onSubmit(d).catch((e) => toast.error(mensajeDeError(e))),
          )}
          noValidate
        >
          <Field label="Título" htmlFor="titulo" error={errors.titulo?.message}>
            <Input id="titulo" autoFocus {...form.register('titulo')} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tipo" htmlFor="tipo">
              <NativeSelect id="tipo" {...form.register('tipo')}>
                {TIPOS_LECCION.map((t) => (
                  <option key={t} value={t}>
                    {etiqueta(t)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Duración (min)" htmlFor="duracion">
              <Input
                id="duracion"
                type="number"
                min={1}
                {...form.register('duracionMinutos', {
                  setValueAs: (v) => (v === '' ? undefined : Number(v)),
                })}
              />
            </Field>
          </div>
          {tipo === 'TEXTO' ? (
            <Field label="Contenido" htmlFor="contenido" error={errors.contenido?.message}>
              <Textarea id="contenido" rows={6} {...form.register('contenido')} />
            </Field>
          ) : (
            <Field
              label={
                tipo === 'VIDEO'
                  ? 'URL del video'
                  : tipo === 'DOCUMENTO'
                    ? 'URL del documento'
                    : 'URL del enlace'
              }
              htmlFor="url"
              error={errors.urlContenido?.message}
              hint={
                tipo === 'DOCUMENTO'
                  ? 'Cuando exista el API, aquí se subirá el archivo a S3/R2 con URL firmada.'
                  : undefined
              }
            >
              <Input
                id="url"
                type="url"
                placeholder="https://"
                {...form.register('urlContenido')}
              />
            </Field>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="solid" disabled={form.formState.isSubmitting}>
              Agregar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
