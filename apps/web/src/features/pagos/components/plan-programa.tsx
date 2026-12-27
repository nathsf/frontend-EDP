import {
  type PlanPago,
  type PlanPagoFormInput,
  type Programa,
  planPagoFormSchema,
} from '@escuela/shared'
import { zodResolver } from '@hookform/resolvers/zod'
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
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/misc'
import { mensajeDeError } from '@/lib/api-client'
import { formatoSoles } from '@/lib/dinero'
import { useGuardarPlan } from '../api'

/** Plan de pagos dentro de la ficha de cada especialidad (admin). */
export function PlanPrograma({ programa, plan }: { programa: Programa; plan?: PlanPago }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <div className="mt-auto pt-4">
      <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-4 text-sm">
        <div>
          <p className="font-medium">Plan de pagos</p>
          <p className="text-xs text-white/55">
            {plan
              ? `${formatoSoles(plan.precio)} en ${plan.numeroCuotas} ${plan.numeroCuotas === 1 ? 'cuota' : 'cuotas'}${plan.montoMatricula ? ` + matrícula ${formatoSoles(plan.montoMatricula)}` : ''}`
              : 'Sin definir'}
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          aria-label={`${plan ? 'Editar' : 'Definir'} plan de pagos de ${programa.nombre}`}
          onClick={() => setAbierto(true)}
        >
          {plan ? 'Editar plan' : 'Definir plan'}
        </Button>
      </div>
      {abierto && <DialogPlan programa={programa} plan={plan} onClose={() => setAbierto(false)} />}
    </div>
  )
}

function DialogPlan({
  programa,
  plan,
  onClose,
}: {
  programa: Programa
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
    },
  })
  const { errors } = form.formState
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Plan de pagos</DialogTitle>
          <DialogDescription>
            {programa.nombre}. Los cambios valen para los cronogramas nuevos; los ya generados
            conservan sus montos.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4 sm:grid-cols-2"
          noValidate
          onSubmit={form.handleSubmit((d) =>
            guardar.mutate(
              { ...d, idPrograma: programa.idPrograma },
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
            label="Precio de la especialidad (S/)"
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
          <Field
            label="Número de cuotas"
            htmlFor="pl-cuotas"
            hint="Una por mes"
            error={errors.numeroCuotas?.message}
          >
            <Input
              id="pl-cuotas"
              type="number"
              min={1}
              max={36}
              {...form.register('numeroCuotas', { valueAsNumber: true })}
            />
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
