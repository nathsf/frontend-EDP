import { type Pago, type RevisarPagoInput, revisarPagoSchema } from '@escuela/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/input'
import { Field } from '@/components/ui/misc'
import { mensajeDeError } from '@/lib/api-client'
import { useRevisarPago } from '../api'

/** Rechaza un pago por verificar o anula uno ya verificado; el motivo lo ve el estudiante. */
export function DialogRechazo({ pago, onClose }: { pago: Pago; onClose: () => void }) {
  const revisar = useRevisarPago()
  const form = useForm<RevisarPagoInput>({
    resolver: zodResolver(revisarPagoSchema),
    defaultValues: { aprobado: false, observacion: '' },
  })
  const anula = pago.estado === 'VERIFICADO'
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{anula ? 'Anular pago' : 'Rechazar pago'}</DialogTitle>
          <DialogDescription>
            La cuota vuelve a quedar por pagar y el estudiante verá el motivo.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={form.handleSubmit((d) =>
            revisar.mutate(
              { ...d, idPago: pago.idPago },
              {
                onSuccess: () => {
                  toast.success(anula ? 'Pago anulado' : 'Pago rechazado')
                  onClose()
                },
                onError: (e) => toast.error(mensajeDeError(e)),
              },
            ),
          )}
        >
          <Field
            label="Motivo"
            htmlFor="rc-motivo"
            error={form.formState.errors.observacion?.message}
          >
            <Textarea
              id="rc-motivo"
              rows={3}
              placeholder="El número de operación no coincide con el abono"
              {...form.register('observacion')}
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="destructive" disabled={revisar.isPending}>
              {anula ? 'Anular pago' : 'Rechazar pago'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
