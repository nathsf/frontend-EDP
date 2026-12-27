import {
  type Cuota,
  MEDIOS_PAGO,
  type RegistrarPagoInput,
  etiqueta,
  exigeOperacion,
  hoyEnLima,
  nombreCuota,
  registrarPagoSchema,
} from '@escuela/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { ImageIcon, XIcon } from 'lucide-react'
import { useRef } from 'react'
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
import { Input, NativeSelect } from '@/components/ui/input'
import { Field } from '@/components/ui/misc'
import { mensajeDeError } from '@/lib/api-client'
import { formatoSoles } from '@/lib/dinero'
import { leerImagen } from '@/lib/imagen'
import { useRegistrarPago } from '../api'

/** Lo usa el estudiante para informar su pago y el admin para registrar uno ya cobrado. */
export function DialogPago({
  cuota,
  descripcion,
  esAdmin = false,
  onClose,
}: {
  cuota: Cuota
  descripcion: string
  esAdmin?: boolean
  onClose: () => void
}) {
  const registrar = useRegistrarPago()
  const archivoRef = useRef<HTMLInputElement>(null)
  const form = useForm<RegistrarPagoInput>({
    resolver: zodResolver(registrarPagoSchema),
    defaultValues: {
      medio: esAdmin ? 'EFECTIVO' : 'YAPE',
      numeroOperacion: '',
      fechaPago: hoyEnLima(),
    },
  })
  const { errors } = form.formState
  const imagen = form.watch('comprobanteUrl')
  const conOperacion = exigeOperacion(form.watch('medio'))

  async function elegirImagen(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    try {
      form.setValue('comprobanteUrl', await leerImagen(archivo), { shouldValidate: true })
    } catch (err) {
      toast.error(mensajeDeError(err))
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {nombreCuota(cuota.numero)}: {formatoSoles(cuota.monto)}
          </DialogTitle>
          <DialogDescription>
            {descripcion}.{' '}
            {esAdmin
              ? 'El pago queda verificado al guardarlo.'
              : 'La escuela revisará tu pago antes de darlo por verificado.'}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4 sm:grid-cols-2"
          noValidate
          onSubmit={form.handleSubmit((d) =>
            registrar.mutate(
              { ...d, idCuota: cuota.idCuota },
              {
                onSuccess: () => {
                  toast.success(esAdmin ? 'Pago registrado' : 'Pago enviado para verificación')
                  onClose()
                },
                onError: (e) => toast.error(mensajeDeError(e)),
              },
            ),
          )}
        >
          <Field label="Medio de pago" htmlFor="pg-medio" error={errors.medio?.message}>
            <NativeSelect id="pg-medio" {...form.register('medio')}>
              {MEDIOS_PAGO.map((m) => (
                <option key={m} value={m}>
                  {etiqueta(m)}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Fecha del pago" htmlFor="pg-fecha" error={errors.fechaPago?.message}>
            <Input id="pg-fecha" type="date" max={hoyEnLima()} {...form.register('fechaPago')} />
          </Field>
          <Field
            className="sm:col-span-2"
            label={conOperacion ? 'Número de operación' : 'Número de recibo (opcional)'}
            htmlFor="pg-op"
            error={errors.numeroOperacion?.message}
          >
            <Input id="pg-op" autoComplete="off" {...form.register('numeroOperacion')} />
          </Field>
          <div className="grid gap-2 sm:col-span-2">
            <span className="text-sm font-medium">Foto o captura del comprobante (opcional)</span>
            {imagen ? (
              <div className="relative overflow-hidden rounded-lg border border-white/15">
                <img src={imagen} alt="Vista previa" className="max-h-56 w-full object-contain" />
                <button
                  type="button"
                  aria-label="Quitar imagen"
                  onClick={() => form.setValue('comprobanteUrl', undefined)}
                  className="absolute top-2 right-2 rounded-full bg-black/70 p-1.5 hover:bg-black"
                >
                  <XIcon className="size-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => archivoRef.current?.click()}
                className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-white/25 py-5 text-sm text-white/60 hover:border-primary hover:text-primary"
              >
                <ImageIcon className="size-5" strokeWidth={1.25} /> Elegir imagen
              </button>
            )}
            {errors.comprobanteUrl && (
              <p className="text-xs text-destructive">{errors.comprobanteUrl.message}</p>
            )}
            <input
              ref={archivoRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={elegirImagen}
            />
          </div>
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="solid" disabled={registrar.isPending}>
              {esAdmin ? 'Registrar pago' : 'Enviar pago'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
