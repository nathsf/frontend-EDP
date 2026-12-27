import { useQuery } from '@tanstack/react-query'
import { SearchIcon } from 'lucide-react'
import { useDeferredValue, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox, Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/misc'
import { mensajeDeError } from '@/lib/api-client'
import { matriculasAdminQuery } from '@/features/matriculas/api'
import { type ResultadoMatriculaMasiva, estudiantesQuery, useMatricularEstudiantes } from '../api'

/** Lista con buscador para marcar estudiantes ya registrados. */
export function SelectorEstudiantes({
  seleccion,
  onChange,
  yaMatriculados = [],
  etiquetaDentro = 'Matriculado',
}: {
  seleccion: number[]
  onChange: (ids: number[]) => void
  yaMatriculados?: number[]
  etiquetaDentro?: string
}) {
  const [buscar, setBuscar] = useState('')
  const q = useDeferredValue(buscar.trim())
  const { data, isPending } = useQuery(estudiantesQuery(q))
  const toggle = (id: number) =>
    onChange(seleccion.includes(id) ? seleccion.filter((x) => x !== id) : [...seleccion, id])

  return (
    <div>
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-white/40" />
        <Input
          className="pl-9"
          placeholder="Buscar por nombre, correo o documento"
          value={buscar}
          onChange={(e) => setBuscar(e.target.value)}
          aria-label="Buscar estudiantes"
        />
      </div>
      {isPending ? (
        <Skeleton className="mt-3 h-32" />
      ) : (
        <ul className="mt-3 max-h-64 space-y-1 overflow-y-auto pr-1">
          {data?.length === 0 && <li className="py-3 text-sm text-white/50">Sin resultados.</li>}
          {data?.map((e) => {
            const dentro = yaMatriculados.includes(e.idEstudiante)
            return (
              <li key={e.idEstudiante}>
                <label
                  className={`flex items-center gap-3 rounded-md px-2 py-1.5 text-sm ${dentro ? 'opacity-50' : 'hover:bg-white/[0.04]'}`}
                >
                  <Checkbox
                    disabled={dentro}
                    checked={dentro || seleccion.includes(e.idEstudiante)}
                    onChange={() => toggle(e.idEstudiante)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{e.nombreCompleto}</span>
                    <span className="block truncate text-xs text-white/45">
                      {e.correo}
                      {e.numeroDocumento && ` · ${e.numeroDocumento}`}
                    </span>
                  </span>
                  {dentro && <span className="text-xs text-primary">{etiquetaDentro}</span>}
                </label>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/** Muestra el resultado por estudiante: las reglas de cupo y prerrequisitos pueden rechazar a algunos. */
export function avisarResultadoMatricula(r: ResultadoMatriculaMasiva[]) {
  const ok = r.filter((x) => x.ok)
  const fallos = r.filter((x) => !x.ok)
  if (ok.length)
    toast.success(
      `${ok.length} estudiante${ok.length > 1 ? 's' : ''} matriculado${ok.length > 1 ? 's' : ''}`,
    )
  for (const f of fallos) toast.error(`${f.estudiante}: ${f.mensaje}`)
}

/** Sección del detalle del curso (admin) para matricular estudiantes existentes. */
export function MatricularEstudiantes({
  idCurso,
  bloqueado,
}: {
  idCurso: number
  bloqueado?: boolean
}) {
  const { data: matriculas } = useQuery(matriculasAdminQuery({ idCurso }))
  const matricular = useMatricularEstudiantes()
  const [sel, setSel] = useState<number[]>([])
  const activos =
    matriculas?.filter((m) => m.estado === 'ACTIVA' || m.estado === 'FINALIZADA') ?? []

  return (
    <section className="rounded-xl border border-white/12 bg-card p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-bold">Estudiantes</h2>
        <span className="text-xs text-white/50">{activos.length} matriculados</span>
      </div>
      <p className="mt-1 mb-4 text-xs text-white/50">
        Matricula a estudiantes ya registrados. Se validan cupo y prerrequisitos.
      </p>
      {bloqueado ? (
        <p className="text-sm text-white/55">El curso terminó o fue cancelado.</p>
      ) : (
        <>
          <SelectorEstudiantes
            seleccion={sel}
            onChange={setSel}
            yaMatriculados={activos.map((m) => m.idEstudiante)}
          />
          <Button
            className="mt-4 w-full"
            disabled={!sel.length || matricular.isPending}
            onClick={() =>
              matricular.mutate(
                { idCurso, idsEstudiantes: sel },
                {
                  onSuccess: (r) => {
                    avisarResultadoMatricula(r)
                    setSel([])
                  },
                  onError: (e) => toast.error(mensajeDeError(e)),
                },
              )
            }
          >
            Matricular {sel.length ? `(${sel.length})` : ''}
          </Button>
        </>
      )}
    </section>
  )
}
