import type { QueryClient } from '@tanstack/react-query'
import { Link, Outlet, createRootRouteWithContext } from '@tanstack/react-router'
import { Toaster } from 'sonner'
import { Button } from '@/components/ui/button'

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: () => (
    <>
      <Outlet />
      <Toaster
        theme="dark"
        position="top-right"
        toastOptions={{ classNames: { toast: '!bg-popover !border-white/15 !text-foreground' } }}
      />
    </>
  ),
  notFoundComponent: () => (
    <div className="fondo-circuito grid min-h-screen place-items-center px-4">
      <div className="marco max-w-md px-8 py-10 text-center">
        <p className="font-display text-5xl font-bold text-primary">404</p>
        <h1 className="mt-3 text-xl font-bold">No encontramos esta página</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Puede que el enlace esté mal escrito o que la página ya no exista.
        </p>
        <Button asChild className="mt-6">
          <Link to="/">Volver al inicio</Link>
        </Button>
      </div>
    </div>
  ),
  errorComponent: ({ error, reset }) => (
    <div className="grid min-h-[50vh] place-items-center px-4">
      <div className="marco max-w-md px-8 py-8 text-center">
        <h1 className="text-lg font-bold">Algo salió mal</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {error instanceof Error ? error.message : String(error)}
        </p>
        <Button className="mt-5" onClick={reset}>
          Reintentar
        </Button>
      </div>
    </div>
  ),
})
