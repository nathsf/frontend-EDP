import { ESTADOS_MATRICULA, etiqueta } from '@escuela/shared'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { EstadoBadge } from '@/components/estado-badge'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/input'
import { EmptyState, PageHeader, Skeleton } from '@/components/ui/misc'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cursosAdminQuery } from '@/features/cursos/api'
import { matriculasAdminQuery, useCambiarEstadoMatricula } from '@/features/matriculas/api'
import {
  type AccionMatricula,
  DialogCodigoMatricula,
} from '@/features/matriculas/components/dialog-codigo'
import { mensajeDeError } from '@/lib/api-client'
import { formatoFecha } from '@/lib/fechas'

export const Route = createFileRoute('/admin/matriculas')({
  validateSearch: z.object({
    idCurso: z.number().int().optional().catch(undefined),
    estado: z.enum(ESTADOS_MATRICULA).optional().catch(undefined),
  }),
  component: Matriculas,
})

function Matriculas() {
  const filtros = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: cursos } = useQuery(cursosAdminQuery)
  const { data, isPending } = useQuery(matriculasAdminQuery(filtros))
  const cambiar = useCambiarEstadoMatricula()
  const [verificar, setVerificar] = useState<AccionMatricula | null>(null)
  const reactivar = (idMatricula: number) =>
    cambiar.mutate(
      { idMatricula, estado: 'ACTIVA' },
      {
        onSuccess: () => toast.success('Matrícula reactivada'),
        onError: (e) => toast.error(mensajeDeError(e)),
      },
    )

  return (
    <>
      <PageHeader
        title="Matrículas"
        description="Suspender o retirar pide un código enviado a tu correo. Al reactivar se vuelve a validar el cupo."
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <NativeSelect
          className="sm:w-80"
          aria-label="Curso"
          value={filtros.idCurso ?? ''}
          onChange={(e) =>
            navigate({
              search: (s) => ({
                ...s,
                idCurso: e.target.value ? Number(e.target.value) : undefined,
              }),
            })
          }
        >
          <option value="">Todos los cursos</option>
          {cursos?.map((c) => (
            <option key={c.idCurso} value={c.idCurso}>
              {c.codigo} · {c.nombre}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          className="sm:w-48"
          aria-label="Estado"
          value={filtros.estado ?? ''}
          onChange={(e) =>
            navigate({
              search: (s) => ({
                ...s,
                estado: (e.target.value || undefined) as typeof filtros.estado,
              }),
            })
          }
        >
          <option value="">Todos los estados</option>
          {ESTADOS_MATRICULA.map((s) => (
            <option key={s} value={s}>
              {etiqueta(s)}
            </option>
          ))}
        </NativeSelect>
      </div>
      {isPending ? (
        <Skeleton className="h-64" />
      ) : !data?.length ? (
        <EmptyState title="No hay matrículas con esos filtros" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Estudiante</TableHead>
              <TableHead>Curso</TableHead>
              <TableHead>Fecha</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Resultado</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((m) => (
              <TableRow key={m.idMatricula}>
                <TableCell className="font-medium">{m.estudiante}</TableCell>
                <TableCell>
                  <span className="font-display text-xs font-bold text-white/60">
                    {m.curso.codigo}
                  </span>
                </TableCell>
                <TableCell className="text-xs">{formatoFecha(m.fechaMatricula)}</TableCell>
                <TableCell>
                  <EstadoBadge estado={m.estado} />
                </TableCell>
                <TableCell>
                  <EstadoBadge estado={m.resultado} />
                  {m.notaFinal !== null && (
                    <span className="ml-2 text-xs tabular-nums">{m.notaFinal}</span>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  {m.estado === 'ACTIVA' && (
                    <div className="flex justify-end gap-2">
                      {(['SUSPENDIDA', 'RETIRADA'] as const).map((estado) => (
                        <Button
                          key={estado}
                          size="sm"
                          variant={estado === 'RETIRADA' ? 'destructive' : 'outline'}
                          onClick={() =>
                            setVerificar({
                              idMatricula: m.idMatricula,
                              estado,
                              estudiante: m.estudiante,
                              curso: m.curso.nombre,
                            })
                          }
                        >
                          {estado === 'SUSPENDIDA' ? 'Suspender' : 'Retirar'}
                        </Button>
                      ))}
                    </div>
                  )}
                  {(m.estado === 'SUSPENDIDA' || m.estado === 'RETIRADA') && (
                    <Button size="sm" onClick={() => reactivar(m.idMatricula)}>
                      Reactivar
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {verificar && <DialogCodigoMatricula accion={verificar} onClose={() => setVerificar(null)} />}
    </>
  )
}
