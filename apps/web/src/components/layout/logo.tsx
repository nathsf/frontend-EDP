import { Link } from '@tanstack/react-router'
import { cn } from '@/lib/utils'

/** Logo oficial de la Escuela de Construcción Digital (versión blanca, para fondo oscuro). */
export function Logo({ className, to = '/' }: { className?: string; to?: string }) {
  return (
    <Link
      to={to}
      className={cn('inline-flex shrink-0 items-center', className)}
      aria-label="Escuela de Construcción Digital, inicio"
    >
      <img
        src="/logo-ecd.png"
        alt="Escuela de Construcción Digital"
        className="h-9 w-auto"
        width={140}
        height={36}
      />
    </Link>
  )
}
