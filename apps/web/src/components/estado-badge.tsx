import { etiqueta } from '@escuela/shared'
import { Badge } from '@/components/ui/badge'

type Variante = 'default' | 'success' | 'warning' | 'destructive' | 'muted' | 'outline' | 'light'

const VARIANTES: Record<string, Variante> = {
  PUBLICADO: 'default',
  PUBLICADA: 'default',
  EN_CURSO: 'success',
  ACTIVA: 'success',
  ACTIVO: 'success',
  APROBADO: 'success',
  PRESENTE: 'success',
  EMITIDO: 'success',
  CALIFICADO: 'success',
  BORRADOR: 'muted',
  PROGRAMADA: 'default',
  PENDIENTE: 'warning',
  TARDANZA: 'warning',
  ENTREGADO: 'warning',
  SUSPENDIDA: 'warning',
  INACTIVO: 'warning',
  JUSTIFICADO: 'outline',
  FINALIZADO: 'outline',
  FINALIZADA: 'outline',
  CERRADA: 'outline',
  RETIRADA: 'muted',
  DESAPROBADO: 'destructive',
  AUSENTE: 'destructive',
  CANCELADO: 'destructive',
  CANCELADA: 'destructive',
  ANULADO: 'destructive',
  BLOQUEADO: 'destructive',
  AL_DIA: 'success',
  COMPLETO: 'success',
  PAGADA: 'success',
  VERIFICADO: 'success',
  EN_REVISION: 'default',
  POR_VERIFICAR: 'warning',
  ATRASADO: 'destructive',
  VENCIDA: 'destructive',
  RECHAZADO: 'destructive',
}

export function EstadoBadge({ estado, className }: { estado: string; className?: string }) {
  return (
    <Badge variant={VARIANTES[estado] ?? 'outline'} className={className}>
      {etiqueta(estado)}
    </Badge>
  )
}
