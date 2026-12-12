import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { DownloadIcon, ExternalLinkIcon } from 'lucide-react'
import { EstadoBadge } from '@/components/estado-badge'
import { Button } from '@/components/ui/button'
import { Alert, EmptyState, PageHeader, Skeleton } from '@/components/ui/misc'
import { useUsuario } from '@/features/auth/sesion'
import { misCertificadosQuery } from '@/features/certificados/api'
import { BotonPdf } from '@/features/certificados/components/boton-pdf'
import { formatoFecha } from '@/lib/fechas'

export const Route = createFileRoute('/estudiante/certificados')({ component: Certificados })

function Certificados() {
  const usuario = useUsuario()
  const { data, isPending } = useQuery(misCertificadosQuery)
  return (
    <>
      <PageHeader
        title="Mis certificados"
        description="Se emiten automáticamente al aprobar un curso."
      />
      {!usuario?.numeroDocumento && (
        <Alert className="mb-5">
          Registra tu documento de identidad en{' '}
          <Link to="/estudiante/perfil" className="text-primary underline">
            tu perfil
          </Link>{' '}
          para que podamos emitir tus certificados.
        </Alert>
      )}
      {isPending ? (
        <Skeleton className="h-40" />
      ) : !data?.length ? (
        <EmptyState
          title="Aún no tienes certificados"
          description="Cuando apruebes un curso, tu certificado aparecerá aquí."
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {data.map((c) => (
            <article
              key={c.idCertificado}
              className={`marco p-6 ${c.estado === 'ANULADO' ? 'opacity-60' : ''}`}
            >
              <div className="flex items-start justify-between gap-3">
                <img src="/logo-ecd.png" alt="" className="h-7 w-auto" />
                <EstadoBadge estado={c.estado} />
              </div>
              <p className="mt-6 text-xs tracking-[0.14em] text-white/50 uppercase">
                Certificado de aprobación
              </p>
              <h2 className="mt-1 text-lg leading-snug font-bold">{c.curso}</h2>
              <p className="mt-3 text-sm text-white/70">
                {c.nombreEstudiante} · {c.tipoDocumento} {c.numeroDocumento}
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-sm">
                <div>
                  <p className="text-xs text-white/45">Código · {formatoFecha(c.fechaEmision)}</p>
                  <p className="font-mono tracking-wider">{c.codigoValidacion}</p>
                </div>
                <div className="flex gap-2">
                  <Button variant="ghost" size="sm" asChild>
                    <Link to="/validar-certificado" search={{ codigo: c.codigoValidacion }}>
                      Verificar <ExternalLinkIcon />
                    </Link>
                  </Button>
                  {c.urlPdf ? (
                    <Button size="sm" asChild>
                      <a href={c.urlPdf} download>
                        <DownloadIcon /> PDF
                      </a>
                    </Button>
                  ) : (
                    <BotonPdf certificado={c} />
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  )
}
