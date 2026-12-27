import { ESTADOS_ASISTENCIA, type EstadoAsistencia, type Sesion, etiqueta } from '@escuela/shared'
import { useQuery } from '@tanstack/react-query'
import { CheckCheckIcon } from 'lucide-react'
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
import { Alert, Skeleton } from '@/components/ui/misc'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { mensajeDeError } from '@/lib/api-client'
import { formatoFechaHora } from '@/lib/fechas'
import { asistenciasQuery, useSesionesDocente } from '../api'

/** Pasar lista de una clase. */
export function DialogAsistencia({
  idCurso,
  sesion,
  onClose,
}: {
  idCurso: number
  sesion: Pick<Sesion, 'idSesion' | 'titulo' | 'fechaInicio' | 'estado'>
  onClose: () => void
}) {
  const { data, isPending, error } = useQuery(asistenciasQuery(sesion.idSesion))
  const { guardarAsistencia: guardar } = useSesionesDocente(idCurso)
  // Solo lo que el docente cambió: así una recarga de los datos no borra lo que lleva marcado.
  const [cambios, setCambios] = useState<Record<number, EstadoAsistencia>>({})

  const filas = (data ?? []).map((a) => ({ ...a, estado: cambios[a.idMatricula] ?? a.estado }))
  const sinMarcar = filas.filter((a) => !a.estado)
  const modificadas = filas.flatMap((a) =>
    cambios[a.idMatricula] ? [{ idMatricula: a.idMatricula, estado: cambios[a.idMatricula]! }] : [],
  )

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Asistencia</DialogTitle>
          <DialogDescription>
            {sesion.titulo} · {formatoFechaHora(sesion.fechaInicio)}
          </DialogDescription>
        </DialogHeader>
        {isPending ? (
          <Skeleton className="h-40" />
        ) : error ? (
          <Alert variant="destructive">{mensajeDeError(error)}</Alert>
        ) : !filas.length ? (
          <p className="text-sm text-muted-foreground">No hay estudiantes matriculados.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-white/70" aria-live="polite">
                {ESTADOS_ASISTENCIA.map(
                  (e) => `${etiqueta(e)}: ${filas.filter((a) => a.estado === e).length}`,
                ).join(' · ')}
              </p>
              {sinMarcar.length > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setCambios((c) => ({
                      ...c,
                      ...Object.fromEntries(
                        sinMarcar.map((a) => [a.idMatricula, 'PRESENTE' as const]),
                      ),
                    }))
                  }
                >
                  <CheckCheckIcon /> Marcar presentes a los {sinMarcar.length} que faltan
                </Button>
              )}
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Estudiante</TableHead>
                  {ESTADOS_ASISTENCIA.map((e) => (
                    <TableHead key={e} className="text-center">
                      {etiqueta(e)}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filas.map((a) => (
                  <TableRow key={a.idMatricula}>
                    <TableCell className="font-medium">{a.estudiante}</TableCell>
                    {ESTADOS_ASISTENCIA.map((e) => (
                      <TableCell key={e} className="text-center">
                        <input
                          type="radio"
                          aria-label={`${a.estudiante}: ${etiqueta(e)}`}
                          name={`asis-${a.idMatricula}`}
                          className="size-4 accent-[#2ec5c7]"
                          checked={a.estado === e}
                          onChange={() => setCambios((c) => ({ ...c, [a.idMatricula]: e }))}
                        />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {sinMarcar.length > 0 && sesion.estado !== 'FINALIZADA' && (
              <p className="text-xs text-muted-foreground">
                Puedes guardar y seguir después. Al finalizar la clase, quien no esté marcado queda
                ausente.
              </p>
            )}
          </>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cerrar
          </Button>
          <Button
            variant="solid"
            disabled={guardar.isPending || !modificadas.length}
            onClick={() =>
              guardar.mutate(
                { idSesion: sesion.idSesion, asistencias: modificadas },
                {
                  onSuccess: () => {
                    toast.success('Asistencia guardada')
                    onClose()
                  },
                  onError: (e) => toast.error(mensajeDeError(e)),
                },
              )
            }
          >
            Guardar asistencia
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
