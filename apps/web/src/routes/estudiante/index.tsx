import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { LockIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Bienvenida } from '@/components/bienvenida'
import { EmptyState, Progress, Skeleton } from '@/components/ui/misc'
import { EstadoBadge } from '@/components/estado-badge'
import { misMatriculasQuery } from '@/features/matriculas/api'
import { AvisoPagos } from '@/features/pagos/components/aviso-pagos'
import { AlertaClaseEnVivo } from '@/features/sesiones/components/alerta-clase'
import { ProximasClases } from '@/features/sesiones/components/proximas-clases'

export const Route = createFileRoute('/estudiante/')({ component: MisCursos })

function MisCursos() {
  const { data: matriculas, isPending } = useQuery(misMatriculasQuery)
  const activas = matriculas?.filter((m) => m.estado === 'ACTIVA') ?? []
  const otras = matriculas?.filter((m) => m.estado !== 'ACTIVA') ?? []

  return (
    <>
      <Bienvenida
        rol="ESTUDIANTE"
        acciones={
          <Button variant="outline" asChild>
            <Link to="/">Ver catálogo</Link>
          </Button>
        }
      />
      <AlertaClaseEnVivo />
      <AvisoPagos />
      <div className="grid gap-8 xl:grid-cols-[1fr_340px]">
        <section>
          <h2 className="mb-3 text-lg font-bold">En curso</h2>
          {isPending ? (
            <Skeleton className="h-32" />
          ) : activas.length === 0 ? (
            <EmptyState
              title="Aún no llevas cursos"
              description="Busca un curso en el catálogo y matricúlate."
              action={
                <Button asChild>
                  <Link to="/">Ir al catálogo</Link>
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {activas.map((m) => (
                <Link
                  key={m.idMatricula}
                  {...(m.deshabilitadaPorPago
                    ? { to: '/estudiante/pagos' as const }
                    : {
                        to: '/estudiante/cursos/$idCurso' as const,
                        params: { idCurso: m.idCurso },
                      })}
                  className="rounded-xl border border-white/14 bg-card p-5 transition-colors hover:border-white/50"
                >
                  {m.deshabilitadaPorPago && (
                    <Badge variant="destructive" className="float-right">
                      <LockIcon className="size-3" /> Deshabilitado
                    </Badge>
                  )}
                  <span className="rounded-full bg-white px-2.5 py-0.5 font-display text-[11px] font-bold text-black">
                    {m.curso.codigo}
                  </span>
                  <h3 className="mt-3 leading-snug font-bold">{m.curso.nombre}</h3>
                  <div className="mt-5 flex items-center justify-between text-xs text-white/60">
                    <span>Avance</span>
                    <span className="font-medium text-white tabular-nums">
                      {m.porcentajeAvance}%
                    </span>
                  </div>
                  <Progress value={m.porcentajeAvance} className="mt-1.5" />
                </Link>
              ))}
            </div>
          )}

          {otras.length > 0 && (
            <>
              <h2 className="mt-10 mb-3 text-lg font-bold">Historial</h2>
              <ul className="divide-y divide-white/8 rounded-xl border bg-card">
                {otras.map((m) => (
                  <li
                    key={m.idMatricula}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div>
                      <p className="font-medium">{m.curso.nombre}</p>
                      <p className="text-xs text-muted-foreground">
                        {m.curso.codigo}
                        {m.notaFinal !== null && ` · Nota final ${m.notaFinal}`}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <EstadoBadge estado={m.estado} />
                      {m.estado === 'FINALIZADA' && <EstadoBadge estado={m.resultado} />}
                    </div>
                  </li>
                ))}
              </ul>
            </>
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
