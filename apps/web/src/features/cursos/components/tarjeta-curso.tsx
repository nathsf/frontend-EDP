import { type CursoCatalogo, etiqueta, puedeVerCupos } from '@escuela/shared'
import { Link } from '@tanstack/react-router'
import { ArrowUpRightIcon } from 'lucide-react'
import { useUsuario } from '@/features/auth/sesion'
import { formatoFecha } from '@/lib/fechas'

/** Cifras de cupos, solo para docentes y admins; null para estudiantes y visitantes. */
export function useCupos(c: CursoCatalogo) {
  const usuario = useUsuario()
  if (!puedeVerCupos(usuario?.roles)) return null
  if (c.capacidadMaxima === undefined || c.matriculasActivas === undefined) return null
  return {
    libres: Math.max(0, c.capacidadMaxima - c.matriculasActivas),
    matriculados: c.matriculasActivas,
    capacidad: c.capacidadMaxima,
  }
}

export function TarjetaCurso({ curso }: { curso: CursoCatalogo }) {
  const cupos = useCupos(curso)
  return (
    <Link
      to="/cursos/$codigo"
      params={{ codigo: curso.codigo }}
      className="group flex flex-col rounded-2xl border border-white/14 bg-[#0b0d0f]/95 p-6 transition-colors hover:border-white/60 focus-visible:border-primary focus-visible:outline-none"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="rounded-full bg-white px-3 py-1 font-display text-xs font-bold text-black">
          {curso.codigo}
        </span>
        <ArrowUpRightIcon className="size-5 text-white/40 transition-colors group-hover:text-primary" />
      </div>
      <h3 className="mt-5 text-lg leading-snug font-bold text-white">{curso.nombre}</h3>
      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-white/65">{curso.descripcion}</p>
      <dl className="mt-auto grid grid-cols-3 gap-3 border-t border-white/10 pt-4 text-xs">
        <div>
          <dt className="text-white/45">Clases</dt>
          <dd className="mt-0.5 font-medium text-white/90">
            {curso.modalidad === 'MIXTO' ? 'Ambas' : etiqueta(curso.modalidad)}
          </dd>
        </div>
        <div>
          <dt className="text-white/45">Inicio</dt>
          <dd className="mt-0.5 font-medium text-white/90">
            {formatoFecha(curso.fechaInicio + 'T17:00:00Z')}
          </dd>
        </div>
        <div>
          <dt className="text-white/45">Cupos</dt>
          <dd
            className={
              curso.cupoLleno
                ? 'mt-0.5 font-medium text-destructive'
                : 'mt-0.5 font-medium text-primary'
            }
          >
            {curso.cupoLleno ? 'Agotado' : cupos ? `${cupos.libres} libres` : 'Disponibles'}
          </dd>
        </div>
      </dl>
    </Link>
  )
}
