import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { BadgeCheckIcon, ShieldXIcon } from 'lucide-react'
import { useState } from 'react'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { validarCertificadoQuery } from '@/features/certificados/api'
import { ApiError } from '@/lib/api-client'
import { formatoFecha } from '@/lib/fechas'

export const Route = createFileRoute('/_publico/validar-certificado')({
  validateSearch: z.object({ codigo: z.string().optional().catch(undefined) }),
  component: ValidarCertificado,
})

function ValidarCertificado() {
  const { codigo } = Route.useSearch()
  const [valor, setValor] = useState(codigo ?? '')
  const navigate = useNavigate({ from: Route.fullPath })
  const { data, error, isFetching } = useQuery(validarCertificadoQuery(codigo ?? ''))
  const valido = data?.estado === 'EMITIDO'

  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <section className="marco px-6 py-10 sm:px-12">
        <h1 className="text-center text-3xl font-bold">Validar certificado</h1>
        <p className="mt-3 text-center text-white/75">
          Ingresa el código impreso en el certificado para comprobar que fue emitido por la escuela.
        </p>
        <form
          className="mx-auto mt-8 flex max-w-lg flex-col gap-3 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault()
            navigate({ search: { codigo: valor.trim() || undefined } })
          }}
        >
          <Input
            value={valor}
            onChange={(e) => setValor(e.target.value.toUpperCase())}
            placeholder="EDP-BIM1-7Q4K2M"
            aria-label="Código del certificado"
            className="h-11 font-mono tracking-wider"
          />
          <Button type="submit" className="h-11 sm:w-36" disabled={isFetching}>
            {isFetching ? 'Validando…' : 'Validar'}
          </Button>
        </form>

        {codigo && !isFetching && (
          <div className="mx-auto mt-8 max-w-lg">
            {data ? (
              <div
                className={`rounded-xl border p-6 ${valido ? 'border-success/50' : 'border-destructive/50'}`}
              >
                <div className="flex items-center gap-3">
                  {valido ? (
                    <BadgeCheckIcon className="size-7 text-success" />
                  ) : (
                    <ShieldXIcon className="size-7 text-destructive" />
                  )}
                  <p className="font-display text-lg font-bold">
                    {valido ? 'Certificado válido' : 'Certificado anulado'}
                  </p>
                </div>
                <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-white/50">Otorgado a</dt>
                    <dd className="font-medium">{data.nombreEstudiante}</dd>
                  </div>
                  <div>
                    <dt className="text-white/50">Documento</dt>
                    <dd className="font-medium">
                      {data.tipoDocumento} {data.numeroDocumento}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-white/50">Curso</dt>
                    <dd className="font-medium">{data.curso}</dd>
                  </div>
                  <div>
                    <dt className="text-white/50">Fecha de emisión</dt>
                    <dd className="font-medium">{formatoFecha(data.fechaEmision)}</dd>
                  </div>
                  <div>
                    <dt className="text-white/50">Código</dt>
                    <dd className="font-mono">{data.codigoValidacion}</dd>
                  </div>
                </dl>
              </div>
            ) : error instanceof ApiError && error.status === 404 ? (
              <div className="rounded-xl border border-destructive/50 p-6 text-center">
                <ShieldXIcon className="mx-auto size-7 text-destructive" />
                <p className="mt-2 font-display font-bold">
                  No existe un certificado con ese código
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Revisa que lo hayas escrito igual que en el documento.
                </p>
              </div>
            ) : null}
          </div>
        )}
      </section>
    </div>
  )
}
