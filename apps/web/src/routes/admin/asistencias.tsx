import type { AsistenciaSesion } from '@escuela/shared'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { CalendarCheckIcon, ChevronDownIcon, ClipboardListIcon, PercentIcon } from 'lucide-react'
import { useState } from 'react'
import { z } from 'zod'
import { EstadoBadge } from '@/components/estado-badge'
import { NativeSelect } from '@/components/ui/input'
import { Alert, EmptyState, Field, PageHeader, Skeleton, StatCard } from '@/components/ui/misc'
import { cursosAdminQuery, docentesQuery } from '@/features/cursos/api'
import { asistenciasAdminQuery, asistenciasQuery } from '@/features/sesiones/api'
import { mensajeDeError } from '@/lib/api-client'
import { formatoFecha, formatoHora } from '@/lib/fechas'
import { cn } from '@/lib/utils'

const idOpcional = z.coerce.number().int().positive().optional().catch(undefined)

export const Route = createFileRoute('/admin/asistencias')({
  validateSearch: z.object({ idCurso: idOpcional, idDocente: idOpcional }),
  component: AsistenciasAdmin,
})

function AsistenciasAdmin() {
  const filtros = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: cursos } = useQuery(cursosAdminQuery)
  const { data: docentes } = useQuery(docentesQuery)
  const { data: sesiones, isPending, error } = useQuery(asistenciasAdminQuery(filtros))
  const filtrar = (campo: 'idCurso' | 'idDocente', valor: string) =>
    navigate({ search: (s) => ({ ...s, [campo]: valor ? Number(valor) : undefined }) })

  return (
    <>
      <PageHeader
        title="Asistencias"
        description="Asistencia que registran los docentes en cada sesión. Abre una sesión para ver a sus estudiantes."
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:max-w-3xl">
        <Field label="Curso" htmlFor="curso">
          <NativeSelect
            id="curso"
            value={filtros.idCurso ?? ''}
            onChange={(e) => filtrar('idCurso', e.target.value)}
          >
            <option value="">Todos los cursos</option>
            {cursos?.map((c) => (
              <option key={c.idCurso} value={c.idCurso}>
                {c.codigo} · {c.nombre}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Docente" htmlFor="docente">
          <NativeSelect
            id="docente"
            value={filtros.idDocente ?? ''}
            onChange={(e) => filtrar('idDocente', e.target.value)}
          >
            <option value="">Todos los docentes</option>
            {docentes?.map((d) => (
              <option key={d.idDocente} value={d.idDocente}>
                {d.nombreCompleto}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      {isPending ? (
        <Skeleton className="h-64" />
      ) : error ? (
        <Alert variant="destructive">{mensajeDeError(error)}</Alert>
      ) : !sesiones.length ? (
        <EmptyState
          title="No hay sesiones dictadas"
          description="Aquí aparecen las sesiones que ya empezaron. Prueba con otro curso o docente."
        />
      ) : (
        <Resultado
          key={`${filtros.idCurso ?? ''}-${filtros.idDocente ?? ''}`}
          sesiones={sesiones}
        />
      )}
    </>
  )
}

function Resultado({ sesiones }: { sesiones: AsistenciaSesion[] }) {
  const suma = (f: (s: AsistenciaSesion) => number) => sesiones.reduce((t, s) => t + f(s), 0)
  const asistieron = suma((s) => s.resumen.presentes + s.resumen.tardanzas)
  const cuentan = asistieron + suma((s) => s.resumen.ausentes)
  return (
    <>
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Sesiones dictadas" value={sesiones.length} icon={CalendarCheckIcon} />
        <StatCard
          label="Asistencia"
          value={cuentan ? `${Math.round((100 * asistieron) / cuentan)}%` : '—'}
          hint="La tardanza cuenta; la justificada no entra"
          icon={PercentIcon}
        />
        <StatCard
          label="Sesiones con lista pendiente"
          value={sesiones.filter((s) => s.sinMarcar > 0).length}
          icon={ClipboardListIcon}
        />
      </div>
      <ul className="space-y-3">
        {sesiones.map((s, i) => (
          <SesionAsistencia key={s.idSesion} sesion={s} abiertaInicial={i === 0} />
        ))}
      </ul>
    </>
  )
}

function SesionAsistencia({
  sesion: s,
  abiertaInicial,
}: {
  sesion: AsistenciaSesion
  abiertaInicial: boolean
}) {
  const [abierta, setAbierta] = useState(abiertaInicial)
  const idLista = `lista-${s.idSesion}`
  const r = s.resumen
  return (
    <li className="rounded-xl border border-white/12 bg-card">
      <button
        type="button"
        aria-expanded={abierta}
        aria-controls={idLista}
        onClick={() => setAbierta((v) => !v)}
        className="flex w-full items-center gap-4 rounded-xl p-5 text-left transition-colors hover:bg-white/[0.025]"
      >
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-display font-bold">{s.titulo}</span>
            <EstadoBadge estado={s.estado} />
          </span>
          <span className="mt-1 block text-sm text-white/70">
            {s.codigoCurso} · {s.curso}
          </span>
          <span className="mt-0.5 block text-sm text-white/55">
            {s.docente} · {formatoFecha(s.fechaInicio)}, {formatoHora(s.fechaInicio)} a{' '}
            {formatoHora(s.fechaFin)}
          </span>
          <span className="mt-2 block text-xs text-white/55">
            Presentes: {r.presentes} · Tardanzas: {r.tardanzas} · Ausentes: {r.ausentes} ·
            Justificados: {r.justificados}
            {s.sinMarcar > 0 && <span className="text-warning"> · Sin marcar: {s.sinMarcar}</span>}
          </span>
        </span>
        <span className="font-display text-lg font-bold tabular-nums">
          {r.porcentaje === null ? '—' : `${r.porcentaje}%`}
        </span>
        <ChevronDownIcon
          className={cn(
            'size-5 shrink-0 text-white/60 transition-transform',
            abierta && 'rotate-180',
          )}
        />
      </button>
      <div id={idLista} hidden={!abierta} className="border-t border-white/10 px-5 py-3">
        {abierta && <EstudiantesSesion idSesion={s.idSesion} />}
      </div>
    </li>
  )
}

function EstudiantesSesion({ idSesion }: { idSesion: number }) {
  const { data, isPending, error } = useQuery(asistenciasQuery(idSesion))
  if (isPending) return <Skeleton className="h-20" />
  if (error) return <Alert variant="destructive">{mensajeDeError(error)}</Alert>
  if (!data.length) {
    return <p className="py-2 text-sm text-muted-foreground">No hay estudiantes matriculados.</p>
  }
  return (
    <ul className="divide-y divide-white/8">
      {data.map((a) => (
        <li key={a.idMatricula} className="flex items-center justify-between gap-3 py-2.5 text-sm">
          <span className="font-medium">{a.estudiante}</span>
          {a.estado ? (
            <EstadoBadge estado={a.estado} />
          ) : (
            <span className="text-xs text-white/50">Sin marcar</span>
          )}
        </li>
      ))}
    </ul>
  )
}
