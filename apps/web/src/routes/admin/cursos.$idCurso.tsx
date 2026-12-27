import type { Curso } from '@escuela/shared'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowLeftIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { EstadoBadge } from '@/components/estado-badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/input'
import { Alert } from '@/components/ui/misc'
import {
  cursoQuery,
  cursosAdminQuery,
  docentesQuery,
  useAsignarDocente,
  useCambiarEstadoCurso,
  useGuardarCurso,
  useGuardarPrerrequisitos,
} from '@/features/cursos/api'
import { PanelAnuncios } from '@/features/anuncios/components/panel-anuncios'
import { FormCurso } from '@/features/cursos/components/form-curso'
import { MatricularEstudiantes } from '@/features/cursos/components/selector-estudiantes'
import { mensajeDeError } from '@/lib/api-client'

export const Route = createFileRoute('/admin/cursos/$idCurso')({
  params: {
    parse: (p) => ({ idCurso: z.coerce.number().int().parse(p.idCurso) }),
    stringify: (p) => ({ idCurso: String(p.idCurso) }),
  },
  loader: ({ context, params }) => context.queryClient.ensureQueryData(cursoQuery(params.idCurso)),
  component: CursoAdmin,
})

function CursoAdmin() {
  const { idCurso } = Route.useParams()
  const { data: curso } = useSuspenseQuery(cursoQuery(idCurso))
  const guardar = useGuardarCurso(idCurso)
  const estado = useCambiarEstadoCurso()
  const onError = (e: unknown) => toast.error(mensajeDeError(e))

  return (
    <div className="max-w-5xl">
      <Link
        to="/admin/cursos"
        className="inline-flex items-center gap-1.5 text-sm text-white/65 hover:text-white"
      >
        <ArrowLeftIcon className="size-4" /> Cursos
      </Link>
      <div className="mt-4 mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-white px-2.5 py-0.5 font-display text-[11px] font-bold text-black">
              {curso.codigo}
            </span>
            <EstadoBadge estado={curso.estado} />
          </div>
          <h1 className="mt-3 text-2xl font-bold">{curso.nombre}</h1>
        </div>
        <div className="flex gap-2">
          {curso.estado === 'BORRADOR' && (
            <Button
              variant="solid"
              disabled={estado.isPending}
              onClick={() =>
                estado.mutate(
                  { idCurso, accion: 'publicar' },
                  { onSuccess: () => toast.success('Curso publicado en el catálogo') },
                )
              }
            >
              Publicar
            </Button>
          )}
          {(curso.estado === 'BORRADOR' ||
            curso.estado === 'PUBLICADO' ||
            curso.estado === 'EN_CURSO') && (
            <Button
              variant="destructive"
              onClick={() =>
                estado.mutate(
                  { idCurso, accion: 'cancelar' },
                  { onSuccess: () => toast.success('Curso cancelado') },
                )
              }
            >
              Cancelar curso
            </Button>
          )}
        </div>
      </div>
      {estado.isError && (
        <Alert variant="destructive" className="mb-5">
          {mensajeDeError(estado.error)}
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <section className="rounded-xl border border-white/12 bg-card p-6">
          <h2 className="mb-4 font-bold">Datos del curso</h2>
          <FormCurso
            key={curso.idCurso}
            curso={curso}
            onSubmit={(d) =>
              guardar
                .mutateAsync(d)
                .then(() => toast.success('Cambios guardados'))
                .catch(onError)
            }
          />
        </section>
        <div className="space-y-6">
          <DocenteDelCurso idCurso={idCurso} asignados={curso.docentes} />
          <Prerrequisitos idCurso={idCurso} actuales={curso.prerrequisitos.map((p) => p.idCurso)} />
          <MatricularEstudiantes
            idCurso={idCurso}
            bloqueado={curso.estado === 'FINALIZADO' || curso.estado === 'CANCELADO'}
          />
        </div>
      </div>

      <section className="mt-10">
        <h2 className="mb-4 text-xl font-bold">Anuncios del curso</h2>
        <PanelAnuncios idCurso={idCurso} />
      </section>
    </div>
  )
}

function DocenteDelCurso({
  idCurso,
  asignados,
}: {
  idCurso: number
  asignados: Curso['docentes']
}) {
  const { data: docentes } = useQuery(docentesQuery)
  const asignar = useAsignarDocente(idCurso)
  const actual = asignados.find((d) => d.esResponsable)?.idDocente ?? asignados[0]?.idDocente
  const [sel, setSel] = useState(actual)
  useEffect(() => setSel(actual), [actual])
  // Cursos asignados cuando se permitían varios: se quedan así hasta que el admin elija.
  const sobran = asignados.length > 1
  const sinCambios = sel === actual && !sobran

  return (
    <section className="rounded-xl border border-white/12 bg-card p-5">
      <h2 className="font-bold">Docente</h2>
      <p className="mt-1 text-xs text-white/50">
        Cada curso tiene un solo docente. Si eliges a otro, reemplaza al actual, que deja de ver el
        curso.
      </p>
      {sobran && (
        <Alert className="mt-3">
          <span>
            Este curso tiene {asignados.length} docentes:{' '}
            {asignados.map((d) => d.nombreCompleto).join(', ')}. Elige quién se queda y guarda.
          </span>
        </Alert>
      )}
      <ul className="mt-4 space-y-2">
        {docentes?.map((d) => (
          <li key={d.idDocente}>
            <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-white/10 px-3 py-2 hover:bg-white/[0.03]">
              <input
                type="radio"
                name="docente"
                className="size-4 shrink-0 accent-[#2ec5c7]"
                checked={sel === d.idDocente}
                onChange={() => setSel(d.idDocente)}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{d.nombreCompleto}</span>
                <span className="block truncate text-xs text-white/45">{d.especialidad}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <Button
        className="mt-4 w-full"
        disabled={sel === undefined || sinCambios || asignar.isPending}
        onClick={() =>
          sel !== undefined &&
          asignar.mutate(
            { idDocente: sel },
            {
              onSuccess: () => toast.success('Docente guardado'),
              onError: (e) => toast.error(mensajeDeError(e)),
            },
          )
        }
      >
        Guardar docente
      </Button>
    </section>
  )
}

function Prerrequisitos({ idCurso, actuales }: { idCurso: number; actuales: number[] }) {
  const { data: cursos } = useQuery(cursosAdminQuery)
  const guardar = useGuardarPrerrequisitos(idCurso)
  const [sel, setSel] = useState(actuales)
  useEffect(() => setSel(actuales), [actuales])
  const otros = cursos?.filter((c) => c.idCurso !== idCurso) ?? []
  return (
    <section className="rounded-xl border border-white/12 bg-card p-5">
      <h2 className="font-bold">Prerrequisitos</h2>
      <p className="mt-1 text-xs text-white/50">
        Cursos que el estudiante debe haber aprobado para matricularse.
      </p>
      <ul className="mt-4 space-y-1.5">
        {otros.map((c) => (
          <li key={c.idCurso}>
            <label className="flex items-center gap-3 rounded-md px-1 py-1 text-sm hover:bg-white/[0.03]">
              <Checkbox
                checked={sel.includes(c.idCurso)}
                onChange={() =>
                  setSel((s) =>
                    s.includes(c.idCurso) ? s.filter((x) => x !== c.idCurso) : [...s, c.idCurso],
                  )
                }
              />
              <span className="shrink-0 font-display text-xs font-bold whitespace-nowrap text-white/60">
                {c.codigo}
              </span>
              <span className="truncate">{c.nombre}</span>
            </label>
          </li>
        ))}
      </ul>
      <Button
        className="mt-4 w-full"
        disabled={guardar.isPending}
        onClick={() =>
          guardar.mutate(sel, {
            onSuccess: () => toast.success('Prerrequisitos guardados'),
            onError: (e) => toast.error(mensajeDeError(e)),
          })
        }
      >
        Guardar prerrequisitos
      </Button>
    </section>
  )
}
