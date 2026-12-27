import { type Cronograma, DIAS_PLAZO_ATRASO, hoyEnLima } from '@escuela/shared'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Alert } from '@/components/ui/misc'
import { formatoSoles } from '@/lib/dinero'
import { formatoDia, sumarDias } from '@/lib/fechas'
import { misCronogramasQuery } from '../api'

/** Días antes del vencimiento desde los que se avisa. */
const AVISO_DIAS = 7

/** Qué debe saber el estudiante de este cronograma ahora mismo; null si no hay nada que avisar. */
function mensajeDe(c: Cronograma): string | null {
  if (c.estado === 'ANULADO') return null
  const { nombre } = c.concepto
  const esCurso = c.concepto.tipo === 'CURSO'
  const tusCursos = esCurso ? 'tu acceso al curso' : 'tus cursos'
  if (c.cursosDeshabilitados)
    return `${esCurso ? `Tu curso ${nombre} está deshabilitado` : `Tus cursos de ${nombre} están deshabilitados`} por pagos pendientes. Regulariza tu pago y comunícate con la escuela para volver a entrar.`
  if (c.atrasado > 0) {
    const deuda = `Tienes ${formatoSoles(c.atrasado)} en cuotas vencidas de ${nombre}.`
    return c.diasAtraso <= DIAS_PLAZO_ATRASO
      ? `${deuda} Si pasan ${DIAS_PLAZO_ATRASO} días desde el vencimiento sin que pagues, ${esCurso ? 'se deshabilitará' : 'se deshabilitarán'} ${tusCursos}.`
      : `${deuda} Ya pasaron más de ${DIAS_PLAZO_ATRASO} días desde el vencimiento: paga cuanto antes para que no ${esCurso ? 'se deshabilite' : 'se deshabiliten'} ${tusCursos}.`
  }
  if (c.proximoVencimiento && c.proximoVencimiento <= sumarDias(hoyEnLima(), AVISO_DIAS))
    return `Tu próxima cuota de ${nombre} vence el ${formatoDia(c.proximoVencimiento)}.`
  return null
}

export function AvisoCronograma({ c, conEnlace }: { c: Cronograma; conEnlace?: boolean }) {
  const mensaje = mensajeDe(c)
  if (!mensaje) return null
  const grave = c.cursosDeshabilitados || c.atrasado > 0
  return (
    <Alert variant={grave ? 'destructive' : 'default'}>
      {mensaje}
      {conEnlace && (
        <>
          {' '}
          <Link to="/estudiante/pagos" className="font-medium text-primary hover:underline">
            Ver mis pagos
          </Link>
        </>
      )}
    </Alert>
  )
}

/** Avisos de pago en el inicio del estudiante, uno por programa o curso. */
export function AvisoPagos() {
  const { data } = useQuery(misCronogramasQuery)
  const conAviso = data?.filter((c) => mensajeDe(c)) ?? []
  if (!conAviso.length) return null
  return (
    <div className="mb-6 space-y-3">
      {conAviso.map((c) => (
        <AvisoCronograma key={c.idCronograma} c={c} conEnlace />
      ))}
    </div>
  )
}
