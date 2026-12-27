import { etiqueta, hoyEnLima, nombreCuota, planificarCuotas } from '@escuela/shared'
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
import { Input } from '@/components/ui/input'
import { Alert, Field } from '@/components/ui/misc'
import { cursosAdminQuery } from '@/features/cursos/api'
import { SelectorEstudiantes } from '@/features/cursos/components/selector-estudiantes'
import { mensajeDeError } from '@/lib/api-client'
import { formatoSoles } from '@/lib/dinero'
import { formatoDia } from '@/lib/fechas'
import { cronogramasAdminQuery, planesPagoQuery, useGenerarCronogramas } from '../api'
import { SelectConcepto, claveConcepto } from './select-concepto'

/** Inscribe estudiantes en el plan de un programa o curso, con vista previa de los vencimientos. */
export function DialogGenerar({ onClose }: { onClose: () => void }) {
  const { data: cursos } = useQuery(cursosAdminQuery)
  const { data: planes } = useQuery(planesPagoQuery)
  const { data: cronogramas } = useQuery(cronogramasAdminQuery)
  const generar = useGenerarCronogramas()
  const [clave, setClave] = useState('')
  const [estudiantes, setEstudiantes] = useState<number[]>([])
  const [primero, setPrimero] = useState(hoyEnLima)

  const plan = planes?.find((p) => claveConcepto(p) === clave)
  const curso = cursos?.find((c) => claveConcepto({ tipo: 'CURSO', id: c.idCurso }) === clave)
  // Quien ya paga el programa no paga aparte uno de sus cursos.
  const claves = [
    clave,
    ...(curso?.programa
      ? [claveConcepto({ tipo: 'PROGRAMA', id: curso.programa.idPrograma })]
      : []),
  ]
  const conCronograma =
    cronogramas
      ?.filter((c) => claves.includes(claveConcepto(c.concepto)) && c.estado === 'VIGENTE')
      .map((c) => c.idEstudiante) ?? []

  function enviar(e: React.FormEvent) {
    e.preventDefault()
    if (!plan) return
    generar.mutate(
      {
        concepto: { tipo: plan.tipo, id: plan.id },
        idsEstudiantes: estudiantes,
        primerVencimiento: primero,
      },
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
            Para estudiantes que ya estaban matriculados. A los nuevos se les genera solo al
            matricularlos.
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={enviar}>
          <Field label="Programa o curso" htmlFor="ge-concepto">
            <SelectConcepto
              id="ge-concepto"
              vacio="Elige un programa o curso"
              value={clave}
              onChange={(v) => {
                setClave(v)
                setEstudiantes([])
              }}
            />
          </Field>
          <Field
            label="Primer vencimiento"
            htmlFor="ge-fecha"
            hint={plan && `Los siguientes, ${etiqueta(plan.frecuencia ?? 'MENSUAL').toLowerCase()}`}
          >
            <Input
              id="ge-fecha"
              type="date"
              required
              value={primero}
              onChange={(e) => setPrimero(e.target.value)}
            />
          </Field>
          {clave && planes && !plan && (
            <Alert className="sm:col-span-2">
              {curso ? 'Este curso' : 'Este programa'} no tiene plan de pagos.{' '}
              {curso ? (
                <Link
                  to="/admin/cursos/$idCurso"
                  params={{ idCurso: curso.idCurso }}
                  className="font-medium text-primary hover:underline"
                >
                  Definirlo en la ficha del curso
                </Link>
              ) : (
                <Link to="/admin/programas" className="font-medium text-primary hover:underline">
                  Definirlo en Programas
                </Link>
              )}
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
