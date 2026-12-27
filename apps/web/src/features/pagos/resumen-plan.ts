import type { PlanPagoFormInput } from '@escuela/shared'
import { formatoSoles } from '@/lib/dinero'

/** "S/ 300.00 en 2 cuotas, cada 15 días + matrícula S/ 20.00" */
export function resumenPlan(plan: PlanPagoFormInput): string {
  const cuotas =
    plan.numeroCuotas === 1
      ? '1 cuota'
      : `${plan.numeroCuotas} cuotas, ${plan.frecuencia === 'QUINCENAL' ? 'cada 15 días' : 'cada mes'}`
  const matricula = plan.montoMatricula ? ` + matrícula ${formatoSoles(plan.montoMatricula)}` : ''
  return `${formatoSoles(plan.precio)} en ${cuotas}${matricula}`
}
