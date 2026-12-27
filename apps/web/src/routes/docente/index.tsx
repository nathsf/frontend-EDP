import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { EstadoBadge } from '@/components/estado-badge'
import { BookOpenIcon, InboxIcon, UsersIcon } from 'lucide-react'
import { Bienvenida } from '@/components/bienvenida'
import { EmptyState, Skeleton, StatCard } from '@/components/ui/misc'
import { useUsuario } from '@/features/auth/sesion'
import { misCursosDocenteQuery } from '@/features/cursos/api'
import { porCalificarQuery } from '@/features/evaluaciones/api'
import { AlertaClaseEnVivo } from '@/features/sesiones/components/alerta-clase'
import { ProximasClases } from '@/features/sesiones/components/proximas-clases'
import { formatoFecha } from '@/lib/fechas'

export const Route = createFileRoute('/docente/')({ component: InicioDocente })

function InicioDocente() {
  const usuario = useUsuario()
  const { data: cursos, isPending } = useQuery(misCursosDocenteQuery)
  const { data: pendientes } = useQuery(porCalificarQuery)
  const activos = cursos?.filter((c) => c.estado === 'EN_CURSO' || c.estado === 'PUBLICADO') ?? []

  return (
    <>
      <Bienvenida rol="DOCENTE" />
      <AlertaClaseEnVivo />
      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        <StatCard label="Cursos asignados" value={cursos?.length ?? '—'} icon={BookOpenIcon} />
        <StatCard
          label="Estudiantes activos"
          value={activos.reduce((s, c) => s + c.matriculasActivas, 0)}
          icon={UsersIcon}
        />
        <Link
          to="/docente/por-calificar"
          className="rounded-xl transition-colors hover:[&>div]:border-white/50"
        >
          <StatCard
            label="Respuestas por calificar"
            value={pendientes?.length ?? '—'}
            hint="Preguntas abiertas y tareas"
            icon={InboxIcon}
          />
        </Link>
      </div>
      <div className="grid gap-8 xl:grid-cols-[1fr_340px]">
        <section>
          <h2 className="mb-3 text-lg font-bold">Mis cursos</h2>
          {isPending ? (
            <Skeleton className="h-40" />
          ) : !cursos?.length ? (
            <EmptyState
              title="Aún no tienes cursos asignados"
              description="El administrador te asignará a un curso."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {cursos.map((c) => (
                <Link
                  key={c.idCurso}
                  to="/docente/cursos/$idCurso"
                  params={{ idCurso: c.idCurso }}
                  className="rounded-xl border border-white/14 bg-card p-5 transition-colors hover:border-white/50"
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-white px-2.5 py-0.5 font-display text-[11px] font-bold text-black">
                      {c.codigo}
                    </span>
                    <EstadoBadge estado={c.estado} />
                  </div>
                  <h3 className="mt-3 leading-snug font-bold">{c.nombre}</h3>
                  <p className="mt-3 text-xs text-white/55">
                    {c.matriculasActivas} estudiantes · {formatoFecha(c.fechaInicio + 'T17:00:00Z')}{' '}
                    al {formatoFecha(c.fechaFin + 'T17:00:00Z')}
                  </p>
                  {c.docentes.length > 1 &&
                    c.docentes.find((d) => d.idUsuario === usuario?.idUsuario)?.esResponsable && (
                      <p className="mt-2 text-xs text-primary">Eres el docente responsable</p>
                    )}
                </Link>
              ))}
            </div>
          )}
        </section>
        <aside>
          <h2 className="mb-3 text-lg font-bold">Próximas clases</h2>
          <ProximasClases />
        </aside>
      </div>
    </>
  )
}
