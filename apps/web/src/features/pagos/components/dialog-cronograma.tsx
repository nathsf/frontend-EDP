import { type Cronograma, type Cuota, type Pago, etiqueta, nombreCuota } from '@escuela/shared'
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
import { Alert, Field } from '@/components/ui/misc'
import { mensajeDeError } from '@/lib/api-client'
import { useAnularCronograma, useCambiarAcceso, useReprogramarCuota, useRevisarPago } from '../api'
import { ResumenCronograma, TablaCuotas } from './cronograma'
import { DialogPago } from './dialog-pago'
import { DialogRechazo } from './dialog-rechazo'

type Accion =
  | { tipo: 'pagar'; cuota: Cuota }
  | { tipo: 'mover'; cuota: Cuota }
  | { tipo: 'rechazar'; pago: Pago }
  | { tipo: 'anular' }
  | { tipo: 'deshabilitar' }

/** Detalle del cronograma de un estudiante con las acciones del administrador. */
export function DialogCronograma({ c, onClose }: { c: Cronograma; onClose: () => void }) {
  const esCurso = c.concepto.tipo === 'CURSO'
  const [accion, setAccion] = useState<Accion | null>(null)
  const revisar = useRevisarPago()
  const acceso = useCambiarAcceso()
  const cerrar = () => setAccion(null)

  return (
    <>
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-3 pr-6">
              {c.estudiante} <EstadoBadge estado={c.situacion} />
            </DialogTitle>
            <DialogDescription>
              {etiqueta(c.concepto.tipo)}: {c.concepto.nombre}
            </DialogDescription>
          </DialogHeader>
          {c.cursosDeshabilitados && c.estado === 'VIGENTE' && (
            <Alert variant={c.atrasado > 0 ? 'destructive' : 'default'}>
              {esCurso
                ? 'Este curso está deshabilitado'
                : 'Los cursos de este programa están deshabilitados'}{' '}
              para el estudiante.
              {c.atrasado === 0 &&
                ` Ya no tiene cuotas vencidas: puedes ${esCurso ? 'habilitarlo' : 'habilitarlos'}.`}
            </Alert>
          )}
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
              {c.cursosDeshabilitados ? (
                <Button
                  disabled={acceso.isPending}
                  onClick={() =>
                    acceso.mutate(
                      { idCronograma: c.idCronograma, cursosDeshabilitados: false },
                      {
                        onSuccess: () =>
                          toast.success(esCurso ? 'Curso habilitado' : 'Cursos habilitados'),
                        onError: (e) => toast.error(mensajeDeError(e)),
                      },
                    )
                  }
                >
                  {esCurso ? 'Habilitar curso' : 'Habilitar cursos'}
                </Button>
              ) : (
                <Button variant="outline" onClick={() => setAccion({ tipo: 'deshabilitar' })}>
                  {esCurso ? 'Deshabilitar curso' : 'Deshabilitar cursos'}
                </Button>
              )}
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
          descripcion={`${c.estudiante}, ${c.concepto.nombre}`}
          onClose={cerrar}
        />
      )}
      {accion?.tipo === 'rechazar' && <DialogRechazo pago={accion.pago} onClose={cerrar} />}
      {accion?.tipo === 'mover' && <DialogFecha cuota={accion.cuota} onClose={cerrar} />}
      {accion?.tipo === 'deshabilitar' && <DialogDeshabilitar c={c} onClose={cerrar} />}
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

function DialogDeshabilitar({ c, onClose }: { c: Cronograma; onClose: () => void }) {
  const esCurso = c.concepto.tipo === 'CURSO'
  const acceso = useCambiarAcceso()
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{esCurso ? 'Deshabilitar curso' : 'Deshabilitar cursos'}</DialogTitle>
          <DialogDescription>
            {c.estudiante} no podrá entrar {esCurso ? 'al curso' : 'a los cursos de'}{' '}
            {c.concepto.nombre} ni a sus clases y evaluaciones hasta que {esCurso ? 'lo' : 'los'}{' '}
            vuelvas a habilitar. Conserva su matrícula, avance y notas.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="destructive"
            disabled={acceso.isPending}
            onClick={() =>
              acceso.mutate(
                { idCronograma: c.idCronograma, cursosDeshabilitados: true },
                {
                  onSuccess: () => {
                    toast.success(esCurso ? 'Curso deshabilitado' : 'Cursos deshabilitados')
                    onClose()
                  },
                  onError: (e) => toast.error(mensajeDeError(e)),
                },
              )
            }
          >
            {esCurso ? 'Deshabilitar curso' : 'Deshabilitar cursos'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
