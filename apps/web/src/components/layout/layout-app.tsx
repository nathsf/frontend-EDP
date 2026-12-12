import { Link, Outlet } from '@tanstack/react-router'
import { MenuIcon, XIcon } from 'lucide-react'
import { type ComponentType, useState } from 'react'
import { USAR_MOCK } from '@/lib/api-client'
import { cn } from '@/lib/utils'
import { Logo } from './logo'
import { MenuUsuario } from './menu-usuario'

export interface ItemNav {
  to: string
  label: string
  icon: ComponentType<{ className?: string }>
  exact?: boolean
}

/** Layout de las áreas privadas: barra lateral por rol y encabezado. */
export function LayoutApp({ titulo, items }: { titulo: string; items: ItemNav[] }) {
  const [abierto, setAbierto] = useState(false)
  const nav = (
    <nav className="flex flex-col gap-0.5 p-3">
      <p className="px-3 pt-2 pb-3 font-display text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
        {titulo}
      </p>
      {items.map((it) => (
        <Link
          key={it.to}
          to={it.to}
          activeOptions={{ exact: it.exact ?? false }}
          onClick={() => setAbierto(false)}
          className={cn(
            'group relative flex items-center gap-3 rounded-md px-3 py-2 text-[14px] text-white/75 transition-colors hover:bg-white/[0.04] hover:text-white',
            'data-[status=active]:bg-white/[0.05] data-[status=active]:text-white',
            'before:absolute before:top-1.5 before:bottom-1.5 before:left-0 before:w-[2px] before:rounded-full before:bg-primary before:opacity-0 data-[status=active]:before:opacity-100',
          )}
        >
          <it.icon className="size-[18px] text-white/50 group-data-[status=active]:text-primary" />
          {it.label}
        </Link>
      ))}
    </nav>
  )
  return (
    <div className="min-h-screen bg-background">
      {/* Barra lateral fija en escritorio */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-white/8 bg-black lg:flex">
        <div className="flex h-16 items-center border-b border-white/8 px-5">
          <Logo className="[&_img]:h-8" />
        </div>
        <div className="flex-1 overflow-y-auto">{nav}</div>
        {USAR_MOCK && (
          <p className="m-3 rounded-md border border-warning/30 px-3 py-2 text-xs text-warning/90">
            Datos de prueba: el API todavía es simulado.
          </p>
        )}
      </aside>
      {/* Menú móvil */}
      {abierto && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/70" onClick={() => setAbierto(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 border-r border-white/10 bg-black">
            <div className="flex h-16 items-center justify-between border-b border-white/8 px-5">
              <Logo className="[&_img]:h-8" />
              <button
                onClick={() => setAbierto(false)}
                aria-label="Cerrar menú"
                className="text-white/70"
              >
                <XIcon className="size-5" />
              </button>
            </div>
            {nav}
          </aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-white/8 bg-background/90 px-4 backdrop-blur sm:px-6">
          <button
            className="text-white/80 lg:hidden"
            onClick={() => setAbierto(true)}
            aria-label="Abrir menú"
          >
            <MenuIcon className="size-5" />
          </button>
          <div className="lg:hidden">
            <Logo className="[&_img]:h-7" />
          </div>
          <div className="ml-auto">
            <MenuUsuario />
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
