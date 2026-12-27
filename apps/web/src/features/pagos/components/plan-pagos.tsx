import {
  type ConceptoPago,
  type PlanPago,
  type PlanPagoFormInput,
  FRECUENCIAS_PAGO,
  etiqueta,
  mismoConcepto,
  planPagoFormSchema,
} from '@escuela/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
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
import { planesPagoQuery, useGuardarPlan } from '../api'
import { resumenPlan } from '../resumen-plan'

type Concepto = ConceptoPago & { nombre: string }

/** Plan de pagos dentro de la ficha de un programa o de un curso (admin). */
export function PlanPagos({ concepto }: { concepto: Concepto }) {
  const { data: planes } = useQuery(planesPagoQuery)
  const plan = planes?.find((p) => mismoConcepto(p, concepto))
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <div className="flex items-center justify-between gap-3 text-sm">
        <div>
          <h3 className="font-medium">Plan de pagos</h3>
          <p className="text-xs text-white/55">{plan ? resumenPlan(plan) : 'Sin definir'}</p>
        </div>
        <Button
          size="sm"
          variant="outline"
          aria-label={`${plan ? 'Editar' : 'Definir'} plan de pagos de ${concepto.nombre}`}
          disabled={!planes}
          onClick={() => setAbierto(true)}
        >
          {plan ? 'Editar plan' : 'Definir plan'}
        </Button>
      </div>
      {abierto && <DialogPlan concepto={concepto} plan={plan} onClose={() => setAbierto(false)} />}
    </>
  )
}

function DialogPlan({
  concepto,
  plan,
  onClose,
}: {
  concepto: Concepto
  plan?: PlanPago
  onClose: () => void
}) {
  const guardar = useGuardarPlan()
  const form = useForm<PlanPagoFormInput>({
    resolver: zodResolver(planPagoFormSchema),
    defaultValues: {
      montoMatricula: plan?.montoMatricula ?? 0,
      precio: plan?.precio,
      numeroCuotas: plan?.numeroCuotas ?? 3,
      frecuencia: plan?.frecuencia ?? 'MENSUAL',
    },
  })
  const { errors } = form.formState
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Plan de pagos</DialogTitle>
          <DialogDescription>
            {concepto.nombre}. Al matricular a un estudiante sus cuotas se generan solas con este
            plan. Los cronogramas ya generados no cambian.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4 sm:grid-cols-2"
          noValidate
          onSubmit={form.handleSubmit((d) =>
            guardar.mutate(
              { ...d, concepto },
              {
                onSuccess: () => {
                  toast.success('Plan de pagos guardado')
                  onClose()
                },
                onError: (e) => toast.error(mensajeDeError(e)),
              },
            ),
          )}
        >
          <Field
            label={`Precio del ${concepto.tipo === 'CURSO' ? 'curso' : 'programa'} (S/)`}
            htmlFor="pl-precio"
            hint="Sin la matrícula"
            error={errors.precio?.message}
          >
            <Input
              id="pl-precio"
              type="number"
              step="0.01"
              min={0}
              {...form.register('precio', { valueAsNumber: true })}
            />
          </Field>
          <Field label="Número de cuotas" htmlFor="pl-cuotas" error={errors.numeroCuotas?.message}>
            <Input
              id="pl-cuotas"
              type="number"
              min={1}
              max={36}
              {...form.register('numeroCuotas', { valueAsNumber: true })}
            />
          </Field>
          <Field label="Se paga" htmlFor="pl-frecuencia" error={errors.frecuencia?.message}>
            <NativeSelect id="pl-frecuencia" {...form.register('frecuencia')}>
              {FRECUENCIAS_PAGO.map((f) => (
                <option key={f} value={f}>
                  {etiqueta(f)}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field
            label="Matrícula (S/)"
            htmlFor="pl-mat"
            hint="0 si no se cobra aparte"
            error={errors.montoMatricula?.message}
          >
            <Input
              id="pl-mat"
              type="number"
              step="0.01"
              min={0}
              {...form.register('montoMatricula', { valueAsNumber: true })}
            />
          </Field>
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="solid" disabled={guardar.isPending}>
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
