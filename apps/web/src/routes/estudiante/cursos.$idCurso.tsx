import { etiqueta } from '@escuela/shared'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  CheckCircle2Icon,
  CircleIcon,
  ExternalLinkIcon,
  PaperclipIcon,
  PlayCircleIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { EstadoBadge } from '@/components/estado-badge'
import { Button } from '@/components/ui/button'
import { Alert, EmptyState, Progress, Skeleton } from '@/components/ui/misc'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ListaAnuncios } from '@/features/anuncios/components/lista-anuncios'
import { VisorLeccion } from '@/features/contenido/components/visor-leccion'
import { materialesQuery, modulosQuery } from '@/features/contenido/api'
import { cursoQuery } from '@/features/cursos/api'
import { evaluacionesCursoQuery } from '@/features/evaluaciones/api'
import { misMatriculasQuery, progresoQuery, useMarcarLeccion } from '@/features/matriculas/api'
import { misAsistenciasQuery, sesionesCursoQuery } from '@/features/sesiones/api'
import { AlertaClaseEnVivo } from '@/features/sesiones/components/alerta-clase'
import { mensajeDeError } from '@/lib/api-client'
import { formatoFecha, formatoFechaHora, formatoHora } from '@/lib/fechas'
import { cn } from '@/lib/utils'

const TABS = ['contenido', 'clases', 'evaluaciones', 'anuncios'] as const

export const Route = createFileRoute('/estudiante/cursos/$idCurso')({
  params: {
    parse: (p) => ({ idCurso: z.coerce.number().int().parse(p.idCurso) }),
    stringify: (p) => ({ idCurso: String(p.idCurso) }),
  },
  validateSearch: z.object({
    tab: z.enum(TABS).optional().catch(undefined),
    leccion: z.number().int().optional().catch(undefined),
  }),
  loader: async ({ context, params }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(cursoQuery(params.idCurso)),
      context.queryClient.ensureQueryData(misMatriculasQuery),
    ])
  },
  component: Aula,
})

function Aula() {
  const { idCurso } = Route.useParams()
  const { tab = 'contenido' } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: curso } = useSuspenseQuery(cursoQuery(idCurso))
  const { data: matriculas } = useSuspenseQuery(misMatriculasQuery)
  const matricula = matriculas.find((m) => m.idCurso === idCurso)

  if (!matricula) {
    return (
      <EmptyState
        title="No estás matriculado en este curso"
        action={
          <Button asChild>
            <Link to="/">Ir al catálogo</Link>
          </Button>
        }
      />
    )
  }

  return (
    <>
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <span className="rounded-full bg-white px-2.5 py-0.5 font-display text-[11px] font-bold text-black">
            {curso.codigo}
          </span>
          <h1 className="mt-3 text-2xl font-bold sm:text-[1.75rem]">{curso.nombre}</h1>
          <p className="mt-1 text-sm text-white/55">
            {curso.docentes.find((d) => d.esResponsable)?.nombreCompleto} · hasta el{' '}
            {formatoFecha(curso.fechaFin + 'T17:00:00Z')}
          </p>
        </div>
        <div className="w-full max-w-xs">
          <div className="flex justify-between text-xs text-white/60">
            <span>Tu avance</span>
            <span className="font-medium text-white tabular-nums">
              {matricula.porcentajeAvance}%
            </span>
          </div>
          <Progress value={matricula.porcentajeAvance} className="mt-1.5" />
        </div>
      </div>
      {matricula.estado !== 'ACTIVA' && (
        <Alert className="mb-5">
          Tu matrícula está {etiqueta(matricula.estado).toLowerCase()}. Puedes revisar el contenido,
          pero no registrar avance ni rendir evaluaciones.
        </Alert>
      )}

      <AlertaClaseEnVivo idCurso={idCurso} />
      <Tabs
        value={tab}
        onValueChange={(v) =>
          navigate({ search: (s) => ({ ...s, tab: v as (typeof TABS)[number] }) })
        }
      >
        <TabsList>
          <TabsTrigger value="contenido">Contenido</TabsTrigger>
          <TabsTrigger value="clases">Clases y grabaciones</TabsTrigger>
          <TabsTrigger value="evaluaciones">Evaluaciones</TabsTrigger>
          <TabsTrigger value="anuncios">Anuncios</TabsTrigger>
        </TabsList>
        <TabsContent value="contenido">
          <Contenido
            idCurso={idCurso}
            idMatricula={matricula.idMatricula}
            activa={matricula.estado === 'ACTIVA'}
          />
        </TabsContent>
        <TabsContent value="clases">
          <Clases idCurso={idCurso} />
        </TabsContent>
        <TabsContent value="evaluaciones">
          <Evaluaciones idCurso={idCurso} />
        </TabsContent>
        <TabsContent value="anuncios">
          <ListaAnuncios idCurso={idCurso} />
        </TabsContent>
      </Tabs>
    </>
  )
}

function Contenido({
  idCurso,
  idMatricula,
  activa,
}: {
  idCurso: number
  idMatricula: number
  activa: boolean
}) {
  const { leccion: idSeleccion } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: modulos, isPending } = useQuery(modulosQuery(idCurso))
  const { data: materiales = [] } = useQuery(materialesQuery(idCurso))
  const { data: completadas = [] } = useQuery(progresoQuery(idMatricula))
  const marcar = useMarcarLeccion(idMatricula)

  if (isPending) return <Skeleton className="h-80" />
  const lecciones = modulos?.flatMap((m) => m.lecciones) ?? []
  if (!lecciones.length) return <EmptyState title="El docente aún no publica lecciones" />
  const actual =
    lecciones.find((l) => l.idLeccion === idSeleccion) ??
    lecciones.find((l) => !completadas.includes(l.idLeccion)) ??
    lecciones[0]!
  const indice = lecciones.indexOf(actual)
  const siguiente = lecciones[indice + 1]
  const hecha = completadas.includes(actual.idLeccion)
  const ir = (idLeccion: number) => navigate({ search: (s) => ({ ...s, leccion: idLeccion }) })
  const generales = materiales.filter((m) => !m.idLeccion && !m.idSesion)

  return (
    <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
      <nav
        aria-label="Módulos del curso"
        className="h-fit rounded-xl border border-white/12 bg-card lg:sticky lg:top-24"
      >
        {modulos!.map((m) => (
          <div key={m.idModulo} className="border-b border-white/8 last:border-0">
            <p className="px-4 pt-4 pb-2 text-[11px] font-bold tracking-[0.12em] text-white/45 uppercase">
              Módulo {m.orden} · {m.titulo}
            </p>
            <ul className="pb-2">
              {m.lecciones.map((l) => {
                const ok = completadas.includes(l.idLeccion)
                return (
                  <li key={l.idLeccion}>
                    <button
                      onClick={() => ir(l.idLeccion)}
                      className={cn(
                        'flex w-full items-start gap-2.5 px-4 py-2 text-left text-sm text-white/75 hover:bg-white/[0.04]',
                        l.idLeccion === actual.idLeccion && 'bg-white/[0.06] text-white',
                      )}
                    >
                      {ok ? (
                        <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-primary" />
                      ) : (
                        <CircleIcon className="mt-0.5 size-4 shrink-0 text-white/30" />
                      )}
                      <span className="flex-1">{l.titulo}</span>
                      {l.duracionMinutos && (
                        <span className="text-xs text-white/35 tabular-nums">
                          {l.duracionMinutos}′
                        </span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
        {generales.length > 0 && (
          <div className="border-t border-white/8 p-4">
            <p className="text-[11px] font-bold tracking-[0.12em] text-white/45 uppercase">
              Materiales del curso
            </p>
            <ul className="mt-2 space-y-1.5">
              {generales.map((mt) => (
                <li key={mt.idMaterial}>
                  <a
                    href={mt.url}
                    className="inline-flex items-center gap-2 text-sm text-primary hover:underline"
                  >
                    <PaperclipIcon className="size-3.5" /> {mt.titulo}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </nav>

      <section>
        <VisorLeccion
          leccion={actual}
          materiales={materiales.filter((m) => m.idLeccion === actual.idLeccion)}
        />
        <div className="mt-8 flex flex-wrap gap-3 border-t border-white/10 pt-5">
          <Button
            variant={hecha ? 'outline' : 'solid'}
            disabled={!activa || marcar.isPending}
            onClick={() =>
              marcar.mutate(
                { idLeccion: actual.idLeccion, completada: !hecha },
                { onError: (e) => toast.error(mensajeDeError(e)) },
              )
            }
          >
            {hecha ? (
              <>
                <CheckCircle2Icon /> Completada
              </>
            ) : (
              'Marcar como completada'
            )}
          </Button>
          {siguiente && (
            <Button variant="ghost" onClick={() => ir(siguiente.idLeccion)}>
              Siguiente: {siguiente.titulo}
            </Button>
          )}
        </div>
      </section>
    </div>
  )
}

function Clases({ idCurso }: { idCurso: number }) {
  const { data: sesiones, isPending } = useQuery(sesionesCursoQuery(idCurso))
  const { data: asistencias = [] } = useQuery(misAsistenciasQuery(idCurso))
  if (isPending) return <Skeleton className="h-48" />
  if (!sesiones?.length) return <EmptyState title="Aún no hay clases programadas" />
  return (
    <ul className="space-y-3">
      {sesiones.map((s) => {
        const asistencia = asistencias.find((a) => a.idSesion === s.idSesion)
        const enVivo =
          s.estado === 'EN_CURSO' ||
          (new Date(s.fechaInicio) <= new Date() && new Date() <= new Date(s.fechaFin))
        return (
          <li
            key={s.idSesion}
            className="flex flex-col gap-4 rounded-xl border border-white/12 bg-card p-5 sm:flex-row sm:items-center"
          >
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-bold">{s.titulo}</h3>
                <EstadoBadge estado={s.estado} />
                {asistencia && <EstadoBadge estado={asistencia.estado} />}
              </div>
              <p className="mt-1 text-sm text-white/60">
                {formatoFecha(s.fechaInicio)}, {formatoHora(s.fechaInicio)} a{' '}
                {formatoHora(s.fechaFin)} · {etiqueta(s.plataforma)} · {s.docente}
              </p>
            </div>
            {s.urlGrabacion ? (
              <Button variant="outline" asChild>
                <a href={s.urlGrabacion} target="_blank" rel="noreferrer">
                  <PlayCircleIcon /> Ver grabación
                </a>
              </Button>
            ) : s.estado === 'PROGRAMADA' || enVivo ? (
              <Button variant={enVivo ? 'solid' : 'default'} asChild>
                <a href={s.enlace} target="_blank" rel="noreferrer">
                  {enVivo ? 'Entrar ahora' : 'Enlace de la clase'} <ExternalLinkIcon />
                </a>
              </Button>
            ) : (
              <span className="text-sm text-white/40">Grabación aún no disponible</span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function Evaluaciones({ idCurso }: { idCurso: number }) {
  const { data, isPending } = useQuery(evaluacionesCursoQuery(idCurso))
  if (isPending) return <Skeleton className="h-48" />
  if (!data?.length) return <EmptyState title="No hay evaluaciones publicadas" />
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {data.map((e) => {
        const abierta =
          e.estado === 'PUBLICADA' &&
          new Date(e.fechaInicio) <= new Date() &&
          new Date() <= new Date(e.fechaFin)
        return (
          <li
            key={e.idEvaluacion}
            className="flex flex-col rounded-xl border border-white/12 bg-card p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-white/50">{etiqueta(e.tipo)}</span>
              <EstadoBadge estado={e.estado} />
            </div>
            <h3 className="mt-2 font-bold">{e.titulo}</h3>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
              <div>
                <dt className="text-white/45">Duración</dt>
                <dd>{e.duracionMinutos ? `${e.duracionMinutos} min` : 'Libre'}</dd>
              </div>
              <div>
                <dt className="text-white/45">Intentos</dt>
                <dd>{e.intentosPermitidos}</dd>
              </div>
              <div>
                <dt className="text-white/45">Cierra</dt>
                <dd>{formatoFechaHora(e.fechaFin)}</dd>
              </div>
            </dl>
            <div className="mt-4 pt-1">
              <Button asChild variant={abierta ? 'default' : 'outline'} size="sm">
                <Link
                  to="/estudiante/evaluaciones/$idEvaluacion"
                  params={{ idEvaluacion: e.idEvaluacion }}
                >
                  {abierta ? 'Ver y rendir' : 'Ver detalle'}
                </Link>
              </Button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
