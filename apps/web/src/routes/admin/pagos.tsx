import { SITUACIONES_CRONOGRAMA, etiqueta } from '@escuela/shared'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { AlarmClockIcon, CheckIcon, ClockIcon, PlusIcon, WalletIcon } from 'lucide-react'
import { useState } from 'react'
import { z } from 'zod'
import { EstadoBadge } from '@/components/estado-badge'
import { Button } from '@/components/ui/button'
import { Input, NativeSelect } from '@/components/ui/input'
import { Alert, EmptyState, PageHeader, Progress, Skeleton, StatCard } from '@/components/ui/misc'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cronogramasAdminQuery } from '@/features/pagos/api'
import { resumenCuotas } from '@/features/pagos/components/cronograma'
import { DialogCronograma } from '@/features/pagos/components/dialog-cronograma'
import { DialogGenerar } from '@/features/pagos/components/dialog-generar'
import { SelectConcepto, claveConcepto } from '@/features/pagos/components/select-concepto'
import { mensajeDeError } from '@/lib/api-client'
import { formatoSoles } from '@/lib/dinero'
import { formatoDia } from '@/lib/fechas'

const FILTROS = ['POR_VERIFICAR', ...SITUACIONES_CRONOGRAMA, 'DESHABILITADOS'] as const

export const Route = createFileRoute('/admin/pagos')({
  validateSearch: z.object({
    concepto: z
      .string()
      .regex(/^(PROGRAMA|CURSO)-\d+$/)
      .optional()
      .catch(undefined),
    situacion: z.enum(FILTROS).optional().catch(undefined),
  }),
  component: Pagos,
})

function Pagos() {
  const filtros = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data, isPending, error } = useQuery(cronogramasAdminQuery)
  const [buscar, setBuscar] = useState('')
  const [generar, setGenerar] = useState(false)
  const [abierto, setAbierto] = useState<number | null>(null)

  const todos = data ?? []
  const vigentes = todos.filter((c) => c.estado === 'VIGENTE')
  const suma = (campo: 'pagado' | 'saldo' | 'atrasado') =>
    formatoSoles(vigentes.reduce((s, c) => s + c[campo], 0))
  const enRevision = (c: (typeof todos)[number]) =>
    c.estado === 'VIGENTE' ? c.cuotas.filter((q) => q.estado === 'EN_REVISION').length : 0
  const porVerificar = vigentes.reduce((s, c) => s + enRevision(c), 0)

  const q = buscar.trim().toLowerCase()
  const visibles = todos.filter(
    (c) =>
      (!filtros.concepto || claveConcepto(c.concepto) === filtros.concepto) &&
      (!filtros.situacion ||
        (filtros.situacion === 'POR_VERIFICAR'
          ? enRevision(c) > 0
          : filtros.situacion === 'DESHABILITADOS'
            ? c.estado === 'VIGENTE' && c.cursosDeshabilitados
            : c.situacion === filtros.situacion)) &&
      (!q || c.estudiante.toLowerCase().includes(q)),
  )
  const detalle = todos.find((c) => c.idCronograma === abierto)

  return (
    <>
      <PageHeader
        title="Pagos"
        description="Cronograma de cada estudiante por programa o por curso. Se genera solo al matricularlo, con el plan que se define en Programas o en la ficha del curso."
        actions={
          <Button onClick={() => setGenerar(true)}>
            <PlusIcon /> Generar cronograma
          </Button>
        }
      />
      {isPending ? (
        <Skeleton className="h-64" />
      ) : error ? (
        <Alert variant="destructive">{mensajeDeError(error)}</Alert>
      ) : (
        <>
          <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard icon={CheckIcon} label="Cobrado" value={suma('pagado')} />
            <StatCard icon={WalletIcon} label="Por cobrar" value={suma('saldo')} />
            <StatCard icon={AlarmClockIcon} label="Atrasado" value={suma('atrasado')} />
            <StatCard icon={ClockIcon} label="Pagos por verificar" value={porVerificar} />
          </div>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row">
            <Input
              className="sm:w-64"
              placeholder="Buscar estudiante"
              aria-label="Buscar estudiante"
              value={buscar}
              onChange={(e) => setBuscar(e.target.value)}
            />
            <SelectConcepto
              className="sm:w-72"
              aria-label="Programa o curso"
              vacio="Todos los programas y cursos"
              value={filtros.concepto ?? ''}
              onChange={(v) => navigate({ search: (s) => ({ ...s, concepto: v || undefined }) })}
            />
            <NativeSelect
              className="sm:w-52"
              aria-label="Situación"
              value={filtros.situacion ?? ''}
              onChange={(e) =>
                navigate({
                  search: (s) => ({
                    ...s,
                    situacion: (e.target.value || undefined) as typeof filtros.situacion,
                  }),
                })
              }
            >
              <option value="">Todas las situaciones</option>
              {FILTROS.map((s) => (
                <option key={s} value={s}>
                  {etiqueta(s)}
                </option>
              ))}
            </NativeSelect>
          </div>
          {!visibles.length ? (
            <EmptyState
              icon={WalletIcon}
              title={todos.length ? 'Ningún cronograma con esos filtros' : 'Aún no hay cronogramas'}
              description={
                todos.length
                  ? undefined
                  : 'Define el plan de pagos en Programas o en la ficha del curso: al matricular a un estudiante su cronograma se genera solo.'
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Estudiante</TableHead>
                  <TableHead>Situación</TableHead>
                  <TableHead className="w-64">Pagado</TableHead>
                  <TableHead>Próximo vencimiento</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibles.map((c) => (
                  <TableRow key={c.idCronograma}>
                    <TableCell>
                      <p className="font-medium">{c.estudiante}</p>
                      <p className="text-xs text-muted-foreground">
                        {etiqueta(c.concepto.tipo)}: {c.concepto.nombre}
                      </p>
                    </TableCell>
                    <TableCell>
                      <EstadoBadge estado={c.situacion} />
                      {c.situacion === 'ATRASADO' && (
                        <p className="mt-1 text-xs text-destructive">
                          {c.diasAtraso} {c.diasAtraso === 1 ? 'día' : 'días'} de atraso
                        </p>
                      )}
                      {c.estado === 'VIGENTE' && c.cursosDeshabilitados && (
                        <p className="mt-1 text-xs text-white/60">
                          {c.concepto.tipo === 'CURSO'
                            ? 'Curso deshabilitado'
                            : 'Cursos deshabilitados'}
                        </p>
                      )}
                      {enRevision(c) > 0 && (
                        <p className="mt-1 text-xs text-warning">{enRevision(c)} por verificar</p>
                      )}
                    </TableCell>
                    <TableCell>
                      <p className="text-xs whitespace-nowrap tabular-nums">
                        {formatoSoles(c.pagado)} de {formatoSoles(c.total)}
                      </p>
                      <Progress value={(100 * c.pagado) / c.total} className="my-1" />
                      <p className="text-xs whitespace-nowrap text-white/55">{resumenCuotas(c)}</p>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {c.estado === 'VIGENTE' ? formatoDia(c.proximoVencimiento) : '—'}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        aria-label={`Ver cronograma de ${c.estudiante}, ${c.concepto.nombre}`}
                        onClick={() => setAbierto(c.idCronograma)}
                      >
                        Ver cronograma
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </>
      )}
      {generar && <DialogGenerar onClose={() => setGenerar(false)} />}
      {detalle && <DialogCronograma c={detalle} onClose={() => setAbierto(null)} />}
    </>
  )
}
