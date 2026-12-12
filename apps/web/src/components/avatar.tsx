import { cn } from '@/lib/utils'

/** Foto de la persona o, si no tiene, sus iniciales sobre un círculo con borde turquesa. */
export function Avatar({
  nombre,
  fotoUrl,
  className,
}: {
  nombre: string
  fotoUrl?: string | null
  className?: string
}) {
  const iniciales = nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
  return fotoUrl ? (
    <img
      src={fotoUrl}
      alt={nombre}
      className={cn('size-12 shrink-0 rounded-full border border-white/20 object-cover', className)}
    />
  ) : (
    <span
      aria-hidden
      className={cn(
        'grid size-12 shrink-0 place-items-center rounded-full border border-primary/60 bg-primary/5 font-display text-sm font-bold text-primary',
        className,
      )}
    >
      {iniciales}
    </span>
  )
}
