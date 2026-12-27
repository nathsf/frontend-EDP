import { hoyEnLima, nombreCuota, planificarCuotas } from '@escuela/shared'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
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
import { Alert, Field } from '@/components/ui/misc'
import { programasAdminQuery } from '@/features/cursos/api'
import { SelectorEstudiantes } from '@/features/cursos/components/selector-estudiantes'
import { mensajeDeError } from '@/lib/api-client'
import { formatoSoles } from '@/lib/dinero'
import { formatoDia } from '@/lib/fechas'
import { cronogramasAdminQuery, planesPagoQuery, useGenerarCronogramas } from '../api'

/** Inscribe estudiantes en el plan de una especialidad, con vista previa de los vencimientos. */
export function DialogGenerar({ onClose }: { onClose: () => void }) {
  const { data: programas } = useQuery(programasAdminQuery)
  const { data: planes } = useQuery(planesPagoQuery)
  const { data: cronogramas } = useQuery(cronogramasAdminQuery)
  const generar = useGenerarCronogramas()
  const [idPrograma, setIdPrograma] = useState<number | null>(null)
  const [estudiantes, setEstudiantes] = useState<number[]>([])
  const [primero, setPrimero] = useState(hoyEnLima)

  const plan = planes?.find((p) => p.idPrograma === idPrograma)
  const conCronograma =
    cronogramas
      ?.filter((c) => c.programa.idPrograma === idPrograma && c.estado === 'VIGENTE')
      .map((c) => c.idEstudiante) ?? []

  function enviar(e: React.FormEvent) {
    e.preventDefault()
    if (!plan) return
    generar.mutate(
      { idPrograma: plan.idPrograma, idsEstudiantes: estudiantes, primerVencimiento: primero },
      {
        onSuccess: (r) => {
          const ok = r.filter((x) => x.ok).length
          if (ok) toast.success(ok === 1 ? 'Cronograma generado' : `${ok} cronogramas generados`)
          for (const x of r) if (!x.ok) toast.error(`${x.estudiante}: ${x.mensaje}`)
          onClose()
        },
        onError: (err) => toast.error(mensajeDeError(err)),
      },
    )
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Generar cronograma</DialogTitle>
          <DialogDescription>
            Crea las cuotas de cada estudiante según el plan de la especialidad.
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={enviar}>
          <Field label="Especialidad" htmlFor="ge-prog">
            <NativeSelect
              id="ge-prog"
              value={idPrograma ?? ''}
              onChange={(e) => {
                setIdPrograma(Number(e.target.value) || null)
                setEstudiantes([])
              }}
            >
              <option value="">Elige una especialidad</option>
              {programas?.map((p) => (
                <option key={p.idPrograma} value={p.idPrograma}>
                  {p.nombre}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Primer vencimiento" htmlFor="ge-fecha" hint="Los siguientes, cada mes">
            <Input
              id="ge-fecha"
              type="date"
              required
              value={primero}
              onChange={(e) => setPrimero(e.target.value)}
            />
          </Field>
          {idPrograma && planes && !plan && (
            <Alert className="sm:col-span-2">
              Esta especialidad no tiene plan de pagos.{' '}
              <Link to="/admin/programas" className="font-medium text-primary hover:underline">
                Definirlo en Programas
              </Link>
            </Alert>
          )}
          {plan && (
            <>
              <div>
                <p className="mb-2 text-sm font-medium">Estudiantes</p>
                <SelectorEstudiantes
                  seleccion={estudiantes}
                  onChange={setEstudiantes}
                  yaMatriculados={conCronograma}
                  etiquetaDentro="Con cronograma"
                />
              </div>
              <div>
                <p className="mb-2 text-sm font-medium">Vista previa</p>
                <ul className="max-h-72 divide-y divide-white/8 overflow-y-auto rounded-lg border border-white/12 px-3 text-sm">
                  {primero &&
                    planificarCuotas(plan, primero).map((c) => (
                      <li key={c.numero} className="flex justify-between gap-3 py-2">
                        <span>
                          {nombreCuota(c.numero)}
                          <span className="block text-xs text-white/55">
                            {formatoDia(c.fechaVencimiento)}
                          </span>
                        </span>
                        <span className="tabular-nums">{formatoSoles(c.monto)}</span>
                      </li>
                    ))}
                </ul>
                <p className="mt-2 text-right text-sm font-medium">
                  Total {formatoSoles(plan.precio + plan.montoMatricula)}
                </p>
              </div>
            </>
          )}
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="solid"
              disabled={!plan || !primero || !estudiantes.length || generar.isPending}
            >
              Generar {estudiantes.length > 1 ? `(${estudiantes.length})` : ''}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
