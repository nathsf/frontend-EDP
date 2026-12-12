import {
  type AnuncioFormInput,
  type EvaluacionFormInput,
  TIPOS_EVALUACION,
  anuncioFormSchema,
  etiqueta,
  evaluacionFormSchema,
} from '@escuela/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { ArrowLeftIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { EstadoBadge } from '@/components/estado-badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input, NativeSelect, Textarea } from '@/components/ui/input'
import { Alert, EmptyState, Field, Progress, Skeleton } from '@/components/ui/misc'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useCrearAnuncio } from '@/features/anuncios/api'
import { ListaAnuncios } from '@/features/anuncios/components/lista-anuncios'
import { useUsuario } from '@/features/auth/sesion'
import { EditorContenido } from '@/features/contenido/components/editor-contenido'
import { cursoQuery } from '@/features/cursos/api'
import { evaluacionesCursoQuery, useConstructorEvaluaciones } from '@/features/evaluaciones/api'
import { matriculasCursoQuery, useFinalizarMatricula } from '@/features/matriculas/api'
import { SesionesDocente } from '@/features/sesiones/components/sesiones-docente'
import { mensajeDeError } from '@/lib/api-client'
import { formatoFecha, formatoFechaHora, localLimaAIso } from '@/lib/fechas'

const TABS = ['contenido', 'sesiones', 'evaluaciones', 'notas', 'anuncios'] as const

export const Route = createFileRoute('/docente/cursos/$idCurso')({
  params: {
    parse: (p) => ({ idCurso: z.coerce.number().int().parse(p.idCurso) }),
    stringify: (p) => ({ idCurso: String(p.idCurso) }),
  },
  validateSearch: z.object({ tab: z.enum(TABS).optional().catch(undefined) }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(cursoQuery(params.idCurso)),
  component: CursoDocente,
})

function CursoDocente() {
  const { idCurso } = Route.useParams()
  const { tab = 'contenido' } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: curso } = useSuspenseQuery(cursoQuery(idCurso))
  const usuario = useUsuario()
  const esResponsable = !!curso.docentes.find((d) => d.idUsuario === usuario?.idUsuario)
    ?.esResponsable

  return (
    <>
      <Link
        to="/docente"
        className="inline-flex items-center gap-1.5 text-sm text-white/65 hover:text-white"
      >
        <ArrowLeftIcon className="size-4" /> Mis cursos
      </Link>
      <div className="mt-4 mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-white px-2.5 py-0.5 font-display text-[11px] font-bold text-black">
              {curso.codigo}
            </span>
            <EstadoBadge estado={curso.estado} />
          </div>
          <h1 className="mt-3 text-2xl font-bold sm:text-[1.75rem]">{curso.nombre}</h1>
          <p className="mt-1 text-sm text-white/55">
            {curso.matriculasActivas} estudiantes activos · nota aprobatoria {curso.notaAprobatoria}{' '}
            · {formatoFecha(curso.fechaInicio + 'T17:00:00Z')} al{' '}
            {formatoFecha(curso.fechaFin + 'T17:00:00Z')}
          </p>
        </div>
      </div>
      <Tabs
        value={tab}
        onValueChange={(v) => navigate({ search: { tab: v as (typeof TABS)[number] } })}
      >
        <TabsList>
          <TabsTrigger value="contenido">Contenido</TabsTrigger>
          <TabsTrigger value="sesiones">Sesiones y asistencia</TabsTrigger>
          <TabsTrigger value="evaluaciones">Evaluaciones</TabsTrigger>
          <TabsTrigger value="notas">Notas finales</TabsTrigger>
          <TabsTrigger value="anuncios">Anuncios</TabsTrigger>
        </TabsList>
        <TabsContent value="contenido">
          <EditorContenido idCurso={idCurso} />
        </TabsContent>
        <TabsContent value="sesiones">
          <SesionesDocente idCurso={idCurso} />
        </TabsContent>
        <TabsContent value="evaluaciones">
          <EvaluacionesDocente idCurso={idCurso} />
        </TabsContent>
        <TabsContent value="notas">
          <NotasFinales
            idCurso={idCurso}
            notaAprobatoria={curso.notaAprobatoria}
            esResponsable={esResponsable}
          />
        </TabsContent>
        <TabsContent value="anuncios">
          <AnunciosDocente idCurso={idCurso} />
        </TabsContent>
      </Tabs>
    </>
  )
}

function EvaluacionesDocente({ idCurso }: { idCurso: number }) {
  const { data, isPending } = useQuery(evaluacionesCursoQuery(idCurso))
  const { crear } = useConstructorEvaluaciones(idCurso)
  const navigate = useNavigate()
  const [abierto, setAbierto] = useState(false)
  const form = useForm<EvaluacionFormInput>({
    resolver: zodResolver(evaluacionFormSchema),
    defaultValues: {
      titulo: '',
      tipo: 'PRACTICA',
      fechaInicio: '',
      fechaFin: '',
      puntajeMaximo: 20,
      notaMinima: 11,
      intentosPermitidos: 1,
    },
  })
  const { errors } = form.formState
  const num = { setValueAs: (v: string) => (v === '' ? undefined : Number(v)) }

  return (
    <div>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setAbierto(true)}>
          <PlusIcon /> Nueva evaluación
        </Button>
      </div>
      {isPending ? (
        <Skeleton className="h-40" />
      ) : !data?.length ? (
        <EmptyState title="Aún no hay evaluaciones" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Evaluación</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Preguntas</TableHead>
              <TableHead>Disponible</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((e) => (
              <TableRow key={e.idEvaluacion}>
                <TableCell>
                  <p className="font-medium">{e.titulo}</p>
                  <p className="text-xs text-muted-foreground">
                    {etiqueta(e.tipo)} · {e.puntajeMaximo} pts · {e.intentosPermitidos} intento(s)
                  </p>
                </TableCell>
                <TableCell>
                  <EstadoBadge estado={e.estado} />
                </TableCell>
                <TableCell className="tabular-nums">{e.preguntas.length}</TableCell>
                <TableCell className="text-xs">
                  {formatoFechaHora(e.fechaInicio)}
                  <br />
                  {formatoFechaHora(e.fechaFin)}
                </TableCell>
                <TableCell className="text-right">
                  <Button size="sm" variant="outline" asChild>
                    <Link
                      to="/docente/evaluaciones/$idEvaluacion"
                      params={{ idEvaluacion: e.idEvaluacion }}
                    >
                      {e.estado === 'BORRADOR' ? 'Editar preguntas' : 'Ver'}
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Nueva evaluación</DialogTitle>
          </DialogHeader>
          <form
            className="grid gap-4"
            noValidate
            onSubmit={form.handleSubmit(async (d) => {
              try {
                const ev = await crear.mutateAsync({
                  ...d,
                  fechaInicio: localLimaAIso(d.fechaInicio),
                  fechaFin: localLimaAIso(d.fechaFin),
                })
                setAbierto(false)
                navigate({
                  to: '/docente/evaluaciones/$idEvaluacion',
                  params: { idEvaluacion: ev.idEvaluacion },
                })
              } catch (e) {
                toast.error(mensajeDeError(e))
              }
            })}
          >
            <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
              <Field label="Título" htmlFor="titulo" error={errors.titulo?.message}>
                <Input id="titulo" {...form.register('titulo')} />
              </Field>
              <Field label="Tipo" htmlFor="tipo">
                <NativeSelect id="tipo" {...form.register('tipo')}>
                  {TIPOS_EVALUACION.map((t) => (
                    <option key={t} value={t}>
                      {etiqueta(t)}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            </div>
            <Field label="Instrucciones (opcional)" htmlFor="descripcion">
              <Textarea id="descripcion" rows={2} {...form.register('descripcion')} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Desde (hora de Lima)"
                htmlFor="inicio"
                error={errors.fechaInicio?.message}
              >
                <Input id="inicio" type="datetime-local" {...form.register('fechaInicio')} />
              </Field>
              <Field label="Hasta" htmlFor="fin" error={errors.fechaFin?.message}>
                <Input id="fin" type="datetime-local" {...form.register('fechaFin')} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Field
                label="Duración (min)"
                htmlFor="duracion"
                error={errors.duracionMinutos?.message}
              >
                <Input
                  id="duracion"
                  type="number"
                  min={1}
                  placeholder="Libre"
                  {...form.register('duracionMinutos', num)}
                />
              </Field>
              <Field label="Puntaje máx." htmlFor="max" error={errors.puntajeMaximo?.message}>
                <Input id="max" type="number" min={1} {...form.register('puntajeMaximo', num)} />
              </Field>
              <Field label="Nota mínima" htmlFor="min" error={errors.notaMinima?.message}>
                <Input id="min" type="number" min={0} {...form.register('notaMinima', num)} />
              </Field>
              <Field label="Intentos" htmlFor="intentos" error={errors.intentosPermitidos?.message}>
                <Input
                  id="intentos"
                  type="number"
                  min={1}
                  max={10}
                  {...form.register('intentosPermitidos', num)}
                />
              </Field>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setAbierto(false)}>
                Cancelar
              </Button>
              <Button type="submit" variant="solid" disabled={form.formState.isSubmitting}>
                Crear y agregar preguntas
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function NotasFinales({
  idCurso,
  notaAprobatoria,
  esResponsable,
}: {
  idCurso: number
  notaAprobatoria: number
  esResponsable: boolean
}) {
  const { data, isPending } = useQuery(matriculasCursoQuery(idCurso))
  const finalizar = useFinalizarMatricula()
  const [notas, setNotas] = useState<Record<number, string>>({})

  if (isPending) return <Skeleton className="h-40" />
  if (!data?.length) return <EmptyState title="No hay estudiantes matriculados" />
  return (
    <div>
      {!esResponsable && (
        <Alert className="mb-4">
          Solo el docente responsable puede registrar la nota final y cerrar matrículas.
        </Alert>
      )}
      <p className="mb-3 text-sm text-white/55">
        Al finalizar, la base calcula el resultado comparando con la nota aprobatoria (
        {notaAprobatoria}). Si aprueba y tiene documento, se emite su certificado.
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Estudiante</TableHead>
            <TableHead>Avance</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead>Resultado</TableHead>
            <TableHead className="w-48">Nota final</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((m) => {
            const valor = notas[m.idMatricula] ?? m.notaFinal?.toString() ?? ''
            const editable = esResponsable && (m.estado === 'ACTIVA' || m.estado === 'FINALIZADA')
            return (
              <TableRow key={m.idMatricula}>
                <TableCell className="font-medium">{m.estudiante}</TableCell>
                <TableCell className="w-40">
                  <div className="flex items-center gap-2">
                    <Progress value={m.porcentajeAvance} className="w-20" />
                    <span className="text-xs tabular-nums">{m.porcentajeAvance}%</span>
                  </div>
                </TableCell>
                <TableCell>
                  <EstadoBadge estado={m.estado} />
                </TableCell>
                <TableCell>
                  <EstadoBadge estado={m.resultado} />
                </TableCell>
                <TableCell>
                  {editable ? (
                    <form
                      className="flex gap-2"
                      onSubmit={(e) => {
                        e.preventDefault()
                        const nota = Number(valor)
                        if (valor === '' || Number.isNaN(nota) || nota < 0 || nota > 20) {
                          toast.error('La nota va de 0 a 20')
                          return
                        }
                        finalizar.mutate(
                          { idMatricula: m.idMatricula, notaFinal: nota },
                          {
                            onSuccess: (r) =>
                              toast.success(
                                `${r.estudiante}: ${etiqueta(r.resultado).toLowerCase()}`,
                              ),
                            onError: (er) => toast.error(mensajeDeError(er)),
                          },
                        )
                      }}
                    >
                      <Input
                        type="number"
                        step="0.5"
                        min={0}
                        max={20}
                        className="h-8 w-20"
                        aria-label={`Nota final de ${m.estudiante}`}
                        value={valor}
                        onChange={(e) =>
                          setNotas((s) => ({ ...s, [m.idMatricula]: e.target.value }))
                        }
                      />
                      <Button size="sm" type="submit" disabled={finalizar.isPending}>
                        {m.estado === 'FINALIZADA' ? 'Corregir' : 'Finalizar'}
                      </Button>
                    </form>
                  ) : (
                    <span className="font-display font-bold tabular-nums">
                      {m.notaFinal ?? '—'}
                    </span>
                  )}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

function AnunciosDocente({ idCurso }: { idCurso: number }) {
  const crear = useCrearAnuncio(idCurso)
  const form = useForm<AnuncioFormInput>({
    resolver: zodResolver(anuncioFormSchema),
    defaultValues: { titulo: '', contenido: '' },
  })
  const { errors } = form.formState
  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      <form
        className="h-fit rounded-xl border border-white/12 bg-card p-5"
        noValidate
        onSubmit={form.handleSubmit((d) =>
          crear.mutate(
            {
              ...d,
              fechaExpiracion: d.fechaExpiracion ? localLimaAIso(d.fechaExpiracion) : undefined,
            },
            {
              onSuccess: () => {
                toast.success('Anuncio publicado. Se notificará a los matriculados.')
                form.reset()
              },
              onError: (e) => toast.error(mensajeDeError(e)),
            },
          ),
        )}
      >
        <h3 className="font-bold">Nuevo anuncio</h3>
        <div className="mt-4 grid gap-4">
          <Field label="Título" htmlFor="a-titulo" error={errors.titulo?.message}>
            <Input id="a-titulo" {...form.register('titulo')} />
          </Field>
          <Field label="Mensaje" htmlFor="a-contenido" error={errors.contenido?.message}>
            <Textarea id="a-contenido" rows={5} {...form.register('contenido')} />
          </Field>
          <Field label="Visible hasta (opcional)" htmlFor="a-exp">
            <Input id="a-exp" type="datetime-local" {...form.register('fechaExpiracion')} />
          </Field>
          <Button type="submit" variant="solid" disabled={crear.isPending}>
            Publicar anuncio
          </Button>
        </div>
      </form>
      <ListaAnuncios idCurso={idCurso} />
    </div>
  )
}
