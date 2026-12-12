import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { CargandoPagina } from '@/components/cargando'
import { ErrorRuta } from '@/components/error-ruta'
import { sesion } from '@/features/auth/sesion'
import { queryClient } from '@/lib/query-client'
import { routeTree } from './routeTree.gen'
import './styles/index.css'

const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: 'intent',
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
  defaultErrorComponent: ErrorRuta,
  defaultPendingComponent: () => (
    <div className="p-6">
      <CargandoPagina />
    </div>
  ),
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

// Al cerrar o perder la sesión, volver a evaluar los guards de la ruta actual.
sesion.suscribir(() => router.invalidate())

void sesion.restaurar().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>,
  )
})
