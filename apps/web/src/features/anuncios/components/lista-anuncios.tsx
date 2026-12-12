import { useQuery } from '@tanstack/react-query'
import { EmptyState, Skeleton } from '@/components/ui/misc'
import { formatoFechaHora } from '@/lib/fechas'
import { anunciosQuery } from '../api'

export function ListaAnuncios({ idCurso }: { idCurso: number }) {
  const { data, isPending } = useQuery(anunciosQuery(idCurso))
  if (isPending) return <Skeleton className="h-32" />
  if (!data?.length)
    return <EmptyState title="Sin anuncios" description="Aquí verás los avisos del curso." />
  return (
    <ul className="space-y-3">
      {data.map((a) => (
        <li key={a.idAnuncio} className="rounded-xl border border-white/12 bg-card p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-bold">{a.titulo}</h3>
            <p className="text-xs text-white/45">
              {a.autor} · {formatoFechaHora(a.fechaPublicacion)}
            </p>
          </div>
          <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-white/80">
            {a.contenido}
          </p>
          {a.fechaExpiracion && (
            <p className="mt-3 text-xs text-white/40">
              Visible hasta el {formatoFechaHora(a.fechaExpiracion)}
            </p>
          )}
        </li>
      ))}
    </ul>
  )
}
