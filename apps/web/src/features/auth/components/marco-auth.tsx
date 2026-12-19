import type { ReactNode } from 'react'
import { Logo } from '@/components/layout/logo'

export function MarcoAuth({
  titulo,
  descripcion,
  children,
  pie,
  ancho = false,
}: {
  /** Formularios largos (registro) usan una tarjeta más ancha. */
  ancho?: boolean
  titulo: string
  descripcion?: string
  children: ReactNode
  pie?: ReactNode
}) {
  return (
    <div className="fondo-circuito flex min-h-screen flex-col items-center px-4 py-10">
      <Logo className="[&_img]:h-10" />
      <div className={`marco mt-10 w-full px-6 py-8 sm:px-9 ${ancho ? 'max-w-xl' : 'max-w-md'}`}>
        <h1 className="text-2xl font-bold">{titulo}</h1>
        {descripcion && <p className="mt-1.5 text-sm text-white/65">{descripcion}</p>}
        <div className="mt-7">{children}</div>
      </div>
      {pie && <div className="mt-6 text-sm text-white/70">{pie}</div>}
    </div>
  )
}
