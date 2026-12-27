import { etiqueta } from '@escuela/shared'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { ArrowLeftIcon, CornerDownRightIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Avatar } from '@/components/avatar'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/misc'
import { useUsuario } from '@/features/auth/sesion'
import { cursoPorCodigoQuery } from '@/features/cursos/api'
import { useCupos } from '@/features/cursos/components/tarjeta-curso'
import { misMatriculasQuery, useMatricularse } from '@/features/matriculas/api'
import { cobroQuery } from '@/features/pagos/api'
import { resumenPlan } from '@/features/pagos/resumen-plan'
import { mensajeDeError } from '@/lib/api-client'
import { formatoFecha } from '@/lib/fechas'

export const Route = createFileRoute('/_publico/cursos/$codigo')({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(cursoPorCodigoQuery(params.codigo)),
  component: DetalleCurso,
})

function DetalleCurso() {
  const { codigo } = Route.useParams()
  const { data: curso } = useSuspenseQuery(cursoPorCodigoQuery(codigo))
  const usuario = useUsuario()
  const esEstudiante = !!usuario?.roles.includes('ESTUDIANTE')
  const { data: misMatriculas } = useQuery({ ...misMatriculasQuery, enabled: esEstudiante })
  const matricula = misMatriculas?.find((m) => m.idCurso === curso.idCurso)
  const matricular = useMatricularse()
  const navigate = useNavigate()
  const puedeMatricularse =
    esEstudiante && matricula?.estado !== 'ACTIVA' && matricula?.estado !== 'FINALIZADA'
  const { data: cobro } = useQuery({ ...cobroQuery(curso.idCurso), enabled: puedeMatricularse })
  const cupos = useCupos(curso)
  const abierto = curso.estado === 'PUBLICADO' || curso.estado === 'EN_CURSO'
  const responsable = curso.docentes.find((d) => d.esResponsable)

  async function onMatricular() {
    if (!usuario) {
      navigate({ to: '/login', search: { redirect: `/cursos/${codigo}` } })
      return
    }
    try {
      await matricular.mutateAsync(curso.idCurso)
      toast.success('Te matriculaste en el curso')
      navigate({ to: '/estudiante/cursos/$idCurso', params: { idCurso: curso.idCurso } })
    } catch {
      /* el error se muestra abajo */
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm text-white/70 hover:text-white"
      >
        <ArrowLeftIcon className="size-4" /> Todos los cursos
      </Link>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <article className="marco p-7 sm:p-10">
          <div className="flex flex-wrap items-center gap-3">
            <span className="pildora">{curso.codigo}</span>
            {curso.programa && (
              <Link
                to="/"
                search={{ programa: curso.programa.idPrograma }}
                className="text-sm text-primary underline-offset-4 hover:underline"
              >
                Programa: {curso.programa.nombre}
              </Link>
            )}
          </div>
          <h1 className="mt-5 text-3xl leading-tight font-bold sm:text-4xl">{curso.nombre}</h1>
          <p className="mt-4 text-[17px] leading-relaxed text-white/80">{curso.descripcion}</p>

          <h2 className="mt-10 text-lg font-bold">Docentes</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {curso.docentes.map((d) => (
              <li
                key={d.idDocente}
                className="flex items-center gap-4 rounded-xl border border-white/12 p-4"
              >
                <Avatar nombre={d.nombreCompleto} fotoUrl={d.fotoUrl} className="size-14" />
                <div className="min-w-0">
                  <p className="font-medium">{d.nombreCompleto}</p>
                  <p className="text-sm text-muted-foreground">{d.especialidad}</p>
                  {d.esResponsable && (
                    <p className="mt-1 text-xs text-primary">Docente responsable</p>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {curso.prerrequisitos.length > 0 && (
            <>
              <h2 className="mt-10 text-lg font-bold">Requisitos</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Debes haber aprobado estos cursos para matricularte.
              </p>
              <ul className="mt-3 space-y-2">
                {curso.prerrequisitos.map((p) => (
                  <li key={p.idCurso}>
                    <Link
                      to="/cursos/$codigo"
                      params={{ codigo: p.codigo }}
                      className="inline-flex items-center gap-2 text-white/90 underline-offset-4 hover:underline"
                    >
                      <CornerDownRightIcon className="size-4 text-primary" />
                      {p.codigo}: {p.nombre}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </article>

        <aside className="marco h-fit p-6 lg:sticky lg:top-24">
          <dl className="divide-y divide-white/10 text-sm">
            {[
              ['Inicio', formatoFecha(curso.fechaInicio + 'T17:00:00Z')],
              ['Fin', formatoFecha(curso.fechaFin + 'T17:00:00Z')],
              ['Duración', `${curso.duracionHoras} horas`],
              ['Clases', `Virtual, ${etiqueta(curso.modalidad).toLowerCase()}`],
              ['Nivel', etiqueta(curso.nivel)],
              ['Nota aprobatoria', `${curso.notaAprobatoria} / 20`],
              ['Responsable', responsable?.nombreCompleto ?? 'Por asignar'],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2.5">
                <dt className="text-white/55">{k}</dt>
                <dd className="text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>

          {cupos && (
            <div className="mt-5 rounded-xl border border-white/12 p-4">
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-white/60">Cupos libres</span>
                <span
                  className={
                    curso.cupoLleno
                      ? 'font-display text-2xl font-bold text-destructive'
                      : 'font-display text-2xl font-bold text-primary'
                  }
                >
                  {cupos.libres}
                </span>
              </div>
              <p className="mt-1 text-xs text-white/45">
                {cupos.matriculados} de {cupos.capacidad} matriculados
              </p>
            </div>
          )}

          {puedeMatricularse && abierto && cobro?.plan && (
            <div className="mt-5 rounded-xl border border-white/12 p-4 text-sm">
              <p className="font-medium">{resumenPlan(cobro.plan)}</p>
              <p className="mt-1 text-xs text-white/60">
                {cobro.plan.tipo === 'PROGRAMA' &&
                  `Es el precio del programa ${cobro.plan.nombre}. `}
                Al matricularte se genera tu cronograma, con el primer pago hoy.
              </p>
            </div>
          )}

          <div className="mt-5 space-y-3">
            {matricula?.estado === 'ACTIVA' ? (
              <Button variant="solid" className="h-11 w-full" asChild>
                <Link to="/estudiante/cursos/$idCurso" params={{ idCurso: curso.idCurso }}>
                  Ir al aula
                </Link>
              </Button>
            ) : usuario && !esEstudiante ? (
              <p className="text-center text-sm text-muted-foreground">
                Solo los estudiantes pueden matricularse.
              </p>
            ) : (
              <Button
                variant="solid"
                className="h-11 w-full"
                disabled={
                  !abierto ||
                  curso.cupoLleno ||
                  matricular.isPending ||
                  matricula?.estado === 'FINALIZADA'
                }
                onClick={onMatricular}
              >
                {matricula?.estado === 'FINALIZADA'
                  ? 'Ya llevaste este curso'
                  : curso.cupoLleno
                    ? 'Sin cupos disponibles'
                    : matricular.isPending
                      ? 'Matriculando…'
                      : usuario
                        ? 'Matricularme'
                        : 'Inicia sesión para matricularte'}
              </Button>
            )}
            {matricular.isError && (
              <Alert variant="destructive">{mensajeDeError(matricular.error)}</Alert>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
