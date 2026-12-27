import type {
  Cronograma,
  GenerarCronogramasInput,
  PlanPago,
  PlanPagoFormInput,
  RegistrarPagoInput,
  RevisarPagoInput,
} from '@escuela/shared'
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import type { ResultadoMatriculaMasiva } from '@/features/cursos/api'
import { http } from '@/lib/api-client'

export const planesPagoQuery = queryOptions({
  queryKey: ['pagos', 'planes'],
  queryFn: () => http.get<PlanPago[]>('/admin/planes-pago'),
})
export const cronogramasAdminQuery = queryOptions({
  queryKey: ['pagos', 'cronogramas', 'admin'],
  queryFn: () => http.get<Cronograma[]>('/cronogramas'),
})
export const misCronogramasQuery = queryOptions({
  queryKey: ['pagos', 'cronogramas', 'mios'],
  queryFn: () => http.get<Cronograma[]>('/mis-cronogramas'),
})
export const comprobanteQuery = (idPago: number) =>
  queryOptions({
    queryKey: ['pagos', 'comprobante', idPago],
    queryFn: () => http.get<{ url: string }>(`/pagos/${idPago}/comprobante`),
    staleTime: Infinity,
  })

/** Toda acción de pagos refresca planes y cronogramas. */
function useAccion<V, R>(mutationFn: (v: V) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn,
    // También al fallar: suele ser porque alguien más ya cambió la cuota.
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['matriculas'] })
      qc.invalidateQueries({ queryKey: ['pagos', 'cronogramas'] })
      qc.invalidateQueries({ queryKey: ['pagos', 'planes'] })
    },
  })
}

export const useGuardarPlan = () =>
  useAccion(({ idPrograma, ...d }: PlanPagoFormInput & { idPrograma: number }) =>
    http.put<PlanPago>(`/programas/${idPrograma}/plan-pago`, d),
  )
export const useGenerarCronogramas = () =>
  useAccion(({ idPrograma, ...d }: GenerarCronogramasInput & { idPrograma: number }) =>
    http.post<ResultadoMatriculaMasiva[]>(`/programas/${idPrograma}/cronogramas`, d),
  )
export const useRegistrarPago = () =>
  useAccion(({ idCuota, ...d }: RegistrarPagoInput & { idCuota: number }) =>
    http.post<Cronograma>(`/cuotas/${idCuota}/pagos`, d),
  )
export const useRevisarPago = () =>
  useAccion(({ idPago, ...d }: RevisarPagoInput & { idPago: number }) =>
    http.post<Cronograma>(`/pagos/${idPago}/revisar`, d),
  )
export const useReprogramarCuota = () =>
  useAccion(({ idCuota, fechaVencimiento }: { idCuota: number; fechaVencimiento: string }) =>
    http.patch<Cronograma>(`/cuotas/${idCuota}`, { fechaVencimiento }),
  )
export const useAnularCronograma = () =>
  useAccion((idCronograma: number) => http.post<Cronograma>(`/cronogramas/${idCronograma}/anular`))
export const useCambiarAcceso = () =>
  useAccion(({ idCronograma, ...d }: { idCronograma: number; cursosDeshabilitados: boolean }) =>
    http.patch<Cronograma>(`/cronogramas/${idCronograma}/acceso`, d),
  )
