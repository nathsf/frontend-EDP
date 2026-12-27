import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { NativeSelect } from '@/components/ui/input'
import { Alert, EmptyState, Field, PageHeader, Skeleton } from '@/components/ui/misc'
import { misCursosDocenteQuery } from '@/features/cursos/api'
import { RegistroAsistencia } from '@/features/sesiones/components/registro-asistencia'
import { mensajeDeError } from '@/lib/api-client'

export const Route = createFileRoute('/docente/asistencias')({
  validateSearch: z.object({
    curso: z.coerce.number().int().positive().optional().catch(undefined),
  }),
  component: Asistencias,
})

function Asistencias() {
  const { curso } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: cursos, isPending, error } = useQuery(misCursosDocenteQuery)
  const elegido =
    cursos?.find((c) => c.idCurso === curso) ??
    cursos?.find((c) => c.estado === 'EN_CURSO') ??
    cursos?.[0]

  return (
    <>
      <PageHeader
        title="Asistencias"
        description="Pasa lista en tus clases y revisa la asistencia de cada estudiante."
      />
      {isPending ? (
        <Skeleton className="h-64" />
      ) : error ? (
        <Alert variant="destructive">{mensajeDeError(error)}</Alert>
      ) : !elegido ? (
        <EmptyState
          title="Aún no tienes cursos asignados"
          description="El administrador te asignará a un curso."
        />
      ) : (
        <>
          <Field label="Curso" htmlFor="curso" className="mb-6 max-w-md">
            <NativeSelect
              id="curso"
              value={elegido.idCurso}
              onChange={(e) => navigate({ search: { curso: Number(e.target.value) } })}
            >
              {cursos.map((c) => (
                <option key={c.idCurso} value={c.idCurso}>
                  {c.codigo} · {c.nombre}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <RegistroAsistencia key={elegido.idCurso} idCurso={elegido.idCurso} />
        </>
      )}
    </>
  )
}
