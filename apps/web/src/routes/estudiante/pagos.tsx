import type { Cronograma, Cuota } from '@escuela/shared'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { WalletIcon } from 'lucide-react'
import { useState } from 'react'
import { EstadoBadge } from '@/components/estado-badge'
import { Button } from '@/components/ui/button'
import { Alert, EmptyState, PageHeader, Skeleton } from '@/components/ui/misc'
import { misCronogramasQuery } from '@/features/pagos/api'
import { AvisoCronograma } from '@/features/pagos/components/aviso-pagos'
import { ResumenCronograma, TablaCuotas } from '@/features/pagos/components/cronograma'
import { DialogPago } from '@/features/pagos/components/dialog-pago'
import { mensajeDeError } from '@/lib/api-client'

export const Route = createFileRoute('/estudiante/pagos')({ component: MisPagos })

function MisPagos() {
  const { data, isPending, error } = useQuery(misCronogramasQuery)
  const [pagar, setPagar] = useState<{ cuota: Cuota; cronograma: Cronograma } | null>(null)
  return (
    <>
      <PageHeader
        title="Mis pagos"
        description="Cronograma de cada especialidad: qué pagaste, qué falta y cuándo vence."
      />
      {isPending ? (
        <Skeleton className="h-64" />
      ) : error ? (
        <Alert variant="destructive">{mensajeDeError(error)}</Alert>
      ) : !data.length ? (
        <EmptyState
          icon={WalletIcon}
          title="Aún no tienes un cronograma de pagos"
          description="Aparecerá aquí cuando la escuela te inscriba en una especialidad."
        />
      ) : (
        <div className="space-y-10">
          {data.map((c) => (
            <section key={c.idCronograma}>
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <h2 className="text-lg font-bold">{c.programa.nombre}</h2>
                <EstadoBadge estado={c.situacion} />
              </div>
              <div className="mb-4 empty:hidden">
                <AvisoCronograma c={c} />
              </div>
              <ResumenCronograma c={c} />
              <div className="mt-4">
                <TablaCuotas
                  cronograma={c}
                  acciones={
                    c.estado === 'VIGENTE' && c.saldo > 0
                      ? (q) =>
                          (q.estado === 'PENDIENTE' || q.estado === 'VENCIDA') && (
                            <Button size="sm" onClick={() => setPagar({ cuota: q, cronograma: c })}>
                              Informar pago
                            </Button>
                          )
                      : undefined
                  }
                />
              </div>
            </section>
          ))}
        </div>
      )}
      {pagar && (
        <DialogPago
          cuota={pagar.cuota}
          descripcion={pagar.cronograma.programa.nombre}
          onClose={() => setPagar(null)}
        />
      )}
    </>
  )
}
