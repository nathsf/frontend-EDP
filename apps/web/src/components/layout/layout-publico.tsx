import { Link, Outlet } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { useUsuario } from '@/features/auth/sesion'
import { inicioDe } from '@/lib/permisos'
import { Logo } from './logo'
import { MenuUsuario } from './menu-usuario'

const enlaces = [
  { to: '/', label: 'Cursos' },
  { to: '/validar-certificado', label: 'Validar certificado' },
] as const

export function LayoutPublico() {
  const usuario = useUsuario()
  return (
    <div className="fondo-circuito flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-white/8 bg-black/90 backdrop-blur">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center gap-8 px-4 sm:px-6">
          <Logo />
          <nav className="hidden flex-1 items-center justify-center gap-8 md:flex">
            {enlaces.map((e) => (
              <Link
                key={e.to}
                to={e.to}
                activeOptions={{ exact: true }}
                className="text-[15px] text-white/90 transition-colors hover:text-white data-[status=active]:text-primary"
              >
                {e.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 md:ml-0">
            {usuario ? (
              <>
                <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
                  <Link to={inicioDe(usuario)}>Mi aula</Link>
                </Button>
                <MenuUsuario />
              </>
            ) : (
              <>
                <Link
                  to="/registro"
                  className="hidden text-[15px] text-white/90 underline-offset-8 hover:underline sm:block"
                >
                  Crear cuenta
                </Link>
                <Button asChild>
                  <Link to="/login">Iniciar sesión</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-white/8 bg-black/90">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <img
            src="/logo-ecd.png"
            alt="Escuela de Construcción Digital"
            className="h-7 w-auto opacity-80"
          />
          <p>Construcción digital, BIM, obra e infraestructura. Huancayo, Perú.</p>
        </div>
      </footer>
    </div>
  )
}
