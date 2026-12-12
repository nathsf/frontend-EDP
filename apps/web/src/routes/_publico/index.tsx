import { NIVELES_CURSO, etiqueta } from '@escuela/shared'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { SearchIcon } from 'lucide-react'
import { z } from 'zod'
import { Input, NativeSelect } from '@/components/ui/input'
import { EmptyState, Skeleton } from '@/components/ui/misc'
import { catalogoQuery } from '@/features/cursos/api'
import { TarjetaCurso } from '@/features/cursos/components/tarjeta-curso'

const filtros = z.object({
  buscar: z.string().optional().catch(undefined),
  nivel: z.enum(NIVELES_CURSO).optional().catch(undefined),
})

export const Route = createFileRoute('/_publico/')({
  validateSearch: filtros,
  component: Catalogo,
})

function Catalogo() {
  const { buscar, nivel } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: cursos, isPending } = useQuery(catalogoQuery({ buscar, nivel }))

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <section className="marco px-6 py-12 text-center sm:px-12">
        <span className="pildora">Aula virtual</span>
        <h1 className="mx-auto mt-6 max-w-3xl text-3xl leading-tight font-bold text-white sm:text-[2.6rem]">
          Formación BIM y construcción digital
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-[17px] leading-relaxed text-white/80">
          Cursos con clases en vivo, grabaciones, evaluaciones y certificado verificable para
          profesionales de la construcción.
        </p>

        <div className="mx-auto mt-9 flex max-w-2xl flex-col gap-3 sm:flex-row">
          <label className="relative flex-1">
            <span className="sr-only">Buscar curso</span>
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-white/40" />
            <Input
              defaultValue={buscar}
              placeholder="Buscar por nombre o código, por ejemplo BIM"
              className="h-11 pl-9"
              onChange={(e) => {
                const v = e.target.value
                navigate({ search: (s) => ({ ...s, buscar: v || undefined }), replace: true })
              }}
            />
          </label>
          <NativeSelect
            aria-label="Nivel"
            className="h-11 sm:w-48"
            value={nivel ?? ''}
            onChange={(e) =>
              navigate({
                search: (s) => ({ ...s, nivel: (e.target.value || undefined) as typeof nivel }),
                replace: true,
              })
            }
          >
            <option value="">Todos los niveles</option>
            {NIVELES_CURSO.map((n) => (
              <option key={n} value={n}>
                {etiqueta(n)}
              </option>
            ))}
          </NativeSelect>
        </div>
      </section>

      <section className="mt-12">
        <div className="mb-6 flex items-end justify-between">
          <h2 className="text-2xl font-bold">Cursos disponibles</h2>
          {cursos && <p className="text-sm text-muted-foreground">{cursos.length} cursos</p>}
        </div>
        {isPending ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-64 rounded-2xl" />
            ))}
          </div>
        ) : cursos?.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {cursos.map((c) => (
              <TarjetaCurso key={c.idCurso} curso={c} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No hay cursos con esos filtros"
            description="Prueba con otro nombre o quita el filtro de nivel."
          />
        )}
      </section>
    </div>
  )
}
