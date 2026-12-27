import { type Cronograma, type Cuota, type Pago, nombreCuota } from '@escuela/shared'
import { useState } from 'react'
import { toast } from 'sonner'
import { EstadoBadge } from '@/components/estado-badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/misc'
import { mensajeDeError } from '@/lib/api-client'
import { useAnularCronograma, useReprogramarCuota, useRevisarPago } from '../api'
import { ResumenCronograma, TablaCuotas } from './cronograma'
import { DialogPago } from './dialog-pago'
import { DialogRechazo } from './dialog-rechazo'

type Accion =
  | { tipo: 'pagar'; cuota: Cuota }
  | { tipo: 'mover'; cuota: Cuota }
  | { tipo: 'rechazar'; pago: Pago }
  | { tipo: 'anular' }

/** Detalle del cronograma de un estudiante con las acciones del administrador. */
export function DialogCronograma({ c, onClose }: { c: Cronograma; onClose: () => void }) {
  const [accion, setAccion] = useState<Accion | null>(null)
  const revisar = useRevisarPago()
  const cerrar = () => setAccion(null)

  return (
    <>
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-3 pr-6">
              {c.estudiante} <EstadoBadge estado={c.situacion} />
            </DialogTitle>
            <DialogDescription>{c.programa.nombre}</DialogDescription>
          </DialogHeader>
          <ResumenCronograma c={c} />
          <TablaCuotas
            cronograma={c}
            acciones={
              c.estado === 'ANULADO'
                ? undefined
                : (q) => {
                    const pago = q.pagos[0]
                    if (q.estado === 'EN_REVISION' && pago)
                      return (
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            disabled={revisar.isPending}
                            onClick={() =>
                              revisar.mutate(
                                { idPago: pago.idPago, aprobado: true },
                                {
                                  onSuccess: () => toast.success('Pago verificado'),
                                  onError: (e) => toast.error(mensajeDeError(e)),
                                },
                              )
                            }
                          >
                            Verificar
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => setAccion({ tipo: 'rechazar', pago })}
                          >
                            Rechazar
                          </Button>
                        </div>
                      )
                    if (q.estado === 'PAGADA' && pago)
                      return (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setAccion({ tipo: 'rechazar', pago })}
                        >
                          Anular pago
                        </Button>
                      )
                    return (
                      <div className="flex justify-end gap-2">
                        <Button size="sm" onClick={() => setAccion({ tipo: 'pagar', cuota: q })}>
                          Registrar pago
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setAccion({ tipo: 'mover', cuota: q })}
                        >
                          Cambiar fecha
                        </Button>
                      </div>
                    )
                  }
            }
          />
          {c.estado === 'VIGENTE' && (
            <DialogFooter>
              <Button variant="destructive" onClick={() => setAccion({ tipo: 'anular' })}>
                Anular cronograma
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
      {accion?.tipo === 'pagar' && (
        <DialogPago
          esAdmin
          cuota={accion.cuota}
          descripcion={`${c.estudiante}, ${c.programa.nombre}`}
          onClose={cerrar}
        />
      )}
      {accion?.tipo === 'rechazar' && <DialogRechazo pago={accion.pago} onClose={cerrar} />}
      {accion?.tipo === 'mover' && <DialogFecha cuota={accion.cuota} onClose={cerrar} />}
      {accion?.tipo === 'anular' && <DialogAnular c={c} onClose={cerrar} />}
    </>
  )
}

function DialogFecha({ cuota, onClose }: { cuota: Cuota; onClose: () => void }) {
  const reprogramar = useReprogramarCuota()
  const [fecha, setFecha] = useState(cuota.fechaVencimiento)
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cambiar fecha de vencimiento</DialogTitle>
          <DialogDescription>
            {nombreCuota(cuota.numero)}. Las demás cuotas no cambian.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            reprogramar.mutate(
              { idCuota: cuota.idCuota, fechaVencimiento: fecha },
              {
                onSuccess: () => {
                  toast.success('Fecha actualizada')
                  onClose()
                },
                onError: (err) => toast.error(mensajeDeError(err)),
              },
            )
          }}
        >
          <Field label="Nuevo vencimiento" htmlFor="fv">
            <Input
              id="fv"
              type="date"
              required
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="solid" disabled={!fecha || reprogramar.isPending}>
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function DialogAnular({ c, onClose }: { c: Cronograma; onClose: () => void }) {
  const anular = useAnularCronograma()
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Anular cronograma</DialogTitle>
          <DialogDescription>
            Las cuotas de {c.estudiante} dejan de cobrarse y no se puede deshacer. Los pagos quedan
            en el historial y podrás generar un cronograma nuevo.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="destructive"
            disabled={anular.isPending}
            onClick={() =>
              anular.mutate(c.idCronograma, {
                onSuccess: () => {
                  toast.success('Cronograma anulado')
                  onClose()
                },
                onError: (e) => toast.error(mensajeDeError(e)),
              })
            }
          >
            Anular cronograma
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
