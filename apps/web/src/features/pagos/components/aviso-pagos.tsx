import { hoyEnLima } from '@escuela/shared'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Alert } from '@/components/ui/misc'
import { formatoSoles } from '@/lib/dinero'
import { formatoDia, sumarDias } from '@/lib/fechas'
import { misCronogramasQuery } from '../api'

/** Días antes del vencimiento desde los que se avisa. */
const AVISO_DIAS = 7

/** Aviso en el inicio del estudiante: cuotas vencidas o por vencer esta semana. */
export function AvisoPagos() {
  const { data } = useQuery(misCronogramasQuery)
  const vigentes = data?.filter((c) => c.estado === 'VIGENTE') ?? []
  const atrasado = vigentes.reduce((s, c) => s + c.atrasado, 0)
  const proximo = vigentes
    .map((c) => c.proximoVencimiento)
    .filter((f) => f !== null)
    .sort()[0]
  if (!atrasado && (!proximo || proximo > sumarDias(hoyEnLima(), AVISO_DIAS))) return null
  return (
    <Alert variant={atrasado ? 'destructive' : 'default'} className="mb-6">
      {atrasado
        ? `Tienes ${formatoSoles(atrasado)} en cuotas vencidas. `
        : `Tu próxima cuota vence el ${formatoDia(proximo)}. `}
      <Link to="/estudiante/pagos" className="font-medium text-primary hover:underline">
        Ver mis pagos
      </Link>
    </Alert>
  )
}
