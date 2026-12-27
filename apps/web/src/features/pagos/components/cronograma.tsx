import { type Cronograma, type Cuota, etiqueta, nombreCuota } from '@escuela/shared'
import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { EstadoBadge } from '@/components/estado-badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Alert, Progress, Skeleton } from '@/components/ui/misc'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { mensajeDeError } from '@/lib/api-client'
import { formatoSoles } from '@/lib/dinero'
import { formatoDia } from '@/lib/fechas'
import { comprobanteQuery } from '../api'

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/** "Pagó por completo", "Le faltan 3 cuotas"…: la respuesta corta que se busca en un cronograma. */
export function resumenCuotas(c: Cronograma): string {
  if (c.situacion === 'COMPLETO') return 'Todas las cuotas pagadas'
  const faltan = c.cuotas.length - c.cuotasPagadas
  const vencidas = c.cuotas.filter((q) => q.estado === 'VENCIDA').length
  return `${plural(faltan, 'pago pendiente', 'pagos pendientes')}${vencidas ? `, ${plural(vencidas, 'vencido', 'vencidos')}` : ''}`
}

export function ResumenCronograma({ c }: { c: Cronograma }) {
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
        <span>
          <strong className="font-display text-lg tabular-nums">{formatoSoles(c.pagado)}</strong>
          <span className="text-white/60"> pagado de {formatoSoles(c.total)}</span>
        </span>
        <span className="text-white/60">{resumenCuotas(c)}</span>
      </div>
      <Progress value={c.total ? (100 * c.pagado) / c.total : 0} className="mt-2" />
      {c.situacion !== 'ANULADO' && c.saldo > 0 && (
        <p className="mt-2 text-xs text-white/60">
          Saldo {formatoSoles(c.saldo)}
          {c.atrasado > 0 && (
            <span className="text-destructive"> · Atrasado {formatoSoles(c.atrasado)}</span>
          )}
        </p>
      )}
    </div>
  )
}

/** Dice si la cuota va a tiempo: cuánto falta, cuánto se atrasó o si se pagó puntual. */
function Puntualidad({ cuota }: { cuota: Cuota }) {
  const dias = plural(cuota.diasAtraso, 'día', 'días')
  if (cuota.estado === 'VENCIDA') return <span className="text-destructive">{dias} de atraso</span>
  if (cuota.estado === 'PENDIENTE') return <span className="text-white/55">A tiempo</span>
  if (cuota.diasAtraso > 0) return <span className="text-warning">Con {dias} de atraso</span>
  return <span className="text-white/55">A tiempo</span>
}

export function TablaCuotas({
  cronograma,
  acciones,
}: {
  cronograma: Cronograma
  acciones?: (cuota: Cuota) => ReactNode
}) {
  const [comprobante, setComprobante] = useState<number | null>(null)
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Cuota</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead>Vence</TableHead>
            <TableHead className="text-right">Monto</TableHead>
            <TableHead>Pago</TableHead>
            {acciones && <TableHead />}
          </TableRow>
        </TableHeader>
        <TableBody>
          {cronograma.cuotas.map((q) => {
            const ultimo = q.pagos[0]
            return (
              <TableRow key={q.idCuota}>
                <TableCell className="font-medium whitespace-nowrap">
                  {nombreCuota(q.numero)}
                </TableCell>
                <TableCell>
                  <EstadoBadge estado={q.estado} />
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {formatoDia(q.fechaVencimiento)}
                  <p className="text-xs">
                    <Puntualidad cuota={q} />
                  </p>
                </TableCell>
                <TableCell className="text-right whitespace-nowrap tabular-nums">
                  {formatoSoles(q.monto)}
                </TableCell>
                <TableCell className="min-w-40 text-xs">
                  {!ultimo ? (
                    <span className="text-white/45">Sin pago</span>
                  ) : (
                    <>
                      <p className="whitespace-nowrap">
                        {formatoDia(ultimo.fechaPago)} · {etiqueta(ultimo.medio)}
                      </p>
                      {ultimo.numeroOperacion && (
                        <p className="text-white/55">Op. {ultimo.numeroOperacion}</p>
                      )}
                      {ultimo.estado === 'RECHAZADO' && (
                        <p className="text-destructive">Rechazado: {ultimo.observacion}</p>
                      )}
                      {ultimo.tieneComprobante && (
                        <button
                          type="button"
                          className="text-primary underline-offset-4 hover:underline"
                          onClick={() => setComprobante(ultimo.idPago)}
                        >
                          Ver comprobante
                        </button>
                      )}
                    </>
                  )}
                </TableCell>
                {acciones && <TableCell className="text-right">{acciones(q)}</TableCell>}
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      {comprobante !== null && (
        <DialogComprobante idPago={comprobante} onClose={() => setComprobante(null)} />
      )}
    </>
  )
}

export function DialogComprobante({ idPago, onClose }: { idPago: number; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Comprobante de pago</DialogTitle>
        </DialogHeader>
        <ImagenComprobante idPago={idPago} />
      </DialogContent>
    </Dialog>
  )
}

export function ImagenComprobante({ idPago }: { idPago: number }) {
  const { data, error } = useQuery(comprobanteQuery(idPago))
  if (error) return <Alert variant="destructive">{mensajeDeError(error)}</Alert>
  if (!data) return <Skeleton className="h-64" />
  return (
    <img
      src={data.url}
      alt="Comprobante de pago"
      className="max-h-[65vh] w-full rounded-lg border border-white/15 object-contain"
    />
  )
}
