import { type ErrorComponentProps, Link, useRouter } from '@tanstack/react-router'
import { useQueryErrorResetBoundary } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/lib/api-error'

/** Error de una ruta: se muestra dentro del layout, sin perder la navegación. */
export function ErrorRuta({ error }: ErrorComponentProps) {
  const router = useRouter()
  const reset = useQueryErrorResetBoundary()
  useEffect(() => reset.reset(), [reset])
  const esPermiso = error instanceof ApiError && (error.status === 403 || error.status === 404)
  return (
    <div className="mx-auto my-10 max-w-md rounded-2xl border border-border-strong bg-black/80 px-8 py-8 text-center">
      <h1 className="text-lg font-bold">
        {esPermiso ? 'No puedes ver esta página' : 'Algo salió mal'}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {error instanceof Error ? error.message : String(error)}
      </p>
      <div className="mt-5 flex justify-center gap-2">
        <Button variant="outline" asChild>
          <Link to="/">Ir al inicio</Link>
        </Button>
        {!esPermiso && <Button onClick={() => router.invalidate()}>Reintentar</Button>}
      </div>
    </div>
  )
}
