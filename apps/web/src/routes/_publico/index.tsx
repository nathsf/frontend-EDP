import { type CursoCatalogo, MODALIDADES_CURSO, NIVELES_CURSO, etiqueta } from '@escuela/shared'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { SearchIcon } from 'lucide-react'
import { z } from 'zod'
import { Input, NativeSelect } from '@/components/ui/input'
import { EmptyState, Skeleton } from '@/components/ui/misc'
import { catalogoQuery, programasQuery } from '@/features/cursos/api'
import { TarjetaCurso } from '@/features/cursos/components/tarjeta-curso'
import { cn } from '@/lib/utils'

const filtros = z.object({
  buscar: z.string().optional().catch(undefined),
  nivel: z.enum(NIVELES_CURSO).optional().catch(undefined),
  modalidad: z.enum(MODALIDADES_CURSO).optional().catch(undefined),
  programa: z.number().int().optional().catch(undefined),
})

export const Route = createFileRoute('/_publico/')({
  validateSearch: filtros,
  component: Catalogo,
})

/** Etiquetas del filtro: todas las clases son virtuales. */
const OPCIONES_MODALIDAD = [
  { valor: undefined, label: 'Todos' },
  { valor: 'SINCRONO', label: 'Síncrono' },
  { valor: 'ASINCRONO', label: 'Asíncrono' },
  { valor: 'MIXTO', label: 'Ambos' },
] as const

function Catalogo() {
  const { buscar, nivel, modalidad, programa } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: cursos, isPending } = useQuery(
    catalogoQuery({ buscar, nivel, modalidad, programa }),
  )
  const { data: programas } = useQuery(programasQuery)

  // Agrupa por programa (módulo padre); los cursos sueltos van al final.
  const grupos: {
    id: number | null
    nombre: string
    descripcion: string | null
    cursos: CursoCatalogo[]
  }[] = []
  for (const c of cursos ?? []) {
    const id = c.programa?.idPrograma ?? null
    let g = grupos.find((x) => x.id === id)
    if (!g) {
      const p = programas?.find((x) => x.idPrograma === id)
      g = {
        id,
        nombre: c.programa?.nombre ?? 'Otros cursos',
        descripcion: p?.descripcion ?? null,
        cursos: [],
      }
      grupos.push(g)
    }
    g.cursos.push(c)
  }
  grupos.sort((a, b) => {
    if (a.id === null) return 1
    if (b.id === null) return -1
    const oa = programas?.find((p) => p.idPrograma === a.id)?.orden ?? 99
    const ob = programas?.find((p) => p.idPrograma === b.id)?.orden ?? 99
    return oa - ob
  })

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <section className="marco px-6 py-12 text-center sm:px-12">
        <span className="pildora">Aula virtual</span>
        <h1 className="mx-auto mt-6 max-w-3xl text-3xl leading-tight font-bold text-white sm:text-[2.6rem]">
          Formación BIM y construcción digital
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-[17px] leading-relaxed text-white/80">
          Cursos 100% virtuales, con clases en vivo o a tu ritmo, evaluaciones y certificado
          verificable para profesionales de la construcción.
        </p>

        <div className="mx-auto mt-9 grid max-w-3xl gap-3 sm:grid-cols-[1fr_180px_200px]">
          <label className="relative">
            <span className="sr-only">Buscar curso</span>
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-white/40" />
            <Input
              defaultValue={buscar}
              placeholder="Buscar por nombre o código"
              className="h-11 pl-9"
              onChange={(e) => {
                const v = e.target.value
                navigate({ search: (s) => ({ ...s, buscar: v || undefined }), replace: true })
              }}
            />
          </label>
          <NativeSelect
            aria-label="Nivel"
            className="h-11"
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
          <NativeSelect
            aria-label="Programa"
            className="h-11"
            value={programa ?? ''}
            onChange={(e) =>
              navigate({
                search: (s) => ({
                  ...s,
                  programa: e.target.value ? Number(e.target.value) : undefined,
                }),
                replace: true,
              })
            }
          >
            <option value="">Todos los programas</option>
            {programas?.map((p) => (
              <option key={p.idPrograma} value={p.idPrograma}>
                {p.nombre}
              </option>
            ))}
          </NativeSelect>
        </div>

        <div
          className="mt-5 flex flex-wrap items-center justify-center gap-2"
          role="radiogroup"
          aria-label="Tipo de clases"
        >
          <span className="mr-1 text-sm text-white/55">Clases:</span>
          {OPCIONES_MODALIDAD.map((o) => {
            const activo = modalidad === o.valor
            return (
              <button
                key={o.label}
                role="radio"
                aria-checked={activo}
                onClick={() =>
                  navigate({ search: (s) => ({ ...s, modalidad: o.valor }), replace: true })
                }
                className={cn(
                  'rounded-full border px-4 py-1.5 text-sm transition-colors',
                  activo
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-white/20 text-white/75 hover:border-white/50',
                )}
              >
                {o.label}
              </button>
            )
          })}
        </div>
      </section>

      <section className="mt-12 space-y-12">
        {isPending ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-64 rounded-2xl" />
            ))}
          </div>
        ) : grupos.length ? (
          grupos.map((g) => (
            <div key={g.id ?? 'otros'}>
              <div className="mb-5 flex flex-wrap items-end justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  {g.id !== null && (
                    <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">
                      Programa
                    </p>
                  )}
                  <h2 className="mt-1 text-2xl font-bold">{g.nombre}</h2>
                  {g.descripcion && <p className="mt-1 text-sm text-white/60">{g.descripcion}</p>}
                </div>
                <p className="text-sm text-muted-foreground">
                  {g.cursos.length} {g.cursos.length === 1 ? 'curso' : 'cursos'}
                </p>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {g.cursos.map((c) => (
                  <TarjetaCurso key={c.idCurso} curso={c} />
                ))}
              </div>
            </div>
          ))
        ) : (
          <EmptyState
            title="No hay cursos con esos filtros"
            description="Prueba con otro nombre o quita algún filtro."
          />
        )}
      </section>
    </div>
  )
}
