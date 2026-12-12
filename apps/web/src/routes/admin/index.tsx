import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { EstadoBadge } from '@/components/estado-badge'
import { PageHeader, Progress, Skeleton, StatCard } from '@/components/ui/misc'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { resumenAdminQuery } from '@/features/usuarios/api'

export const Route = createFileRoute('/admin/')({ component: Panel })

function Panel() {
  const { data, isPending } = useQuery(resumenAdminQuery)
  if (isPending || !data) return <Skeleton className="h-64" />
  const finalizadas = data.aprobados + data.desaprobados
  const tasa = finalizadas ? Math.round((100 * data.aprobados) / finalizadas) : 0
  return (
    <>
      <PageHeader title="Panel" description="Resumen de la escuela." />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Estudiantes" value={data.estudiantes} hint={`${data.docentes} docentes`} />
        <StatCard
          label="Cursos abiertos"
          value={data.cursosPublicados}
          hint={`${data.cursosBorrador} en borrador`}
        />
        <StatCard label="Matrículas activas" value={data.matriculasActivas} />
        <StatCard
          label="Certificados emitidos"
          value={data.certificadosEmitidos}
          hint={`${tasa}% de aprobación`}
        />
      </div>
      <h2 className="mt-10 mb-3 text-lg font-bold">Ocupación por curso</h2>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Curso</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead className="w-64">Matrículas / cupo</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.porCurso.map((c) => {
            const pct = Math.min(100, Math.round((100 * c.matriculas) / c.capacidad))
            return (
              <TableRow key={c.codigo}>
                <TableCell>
                  <p className="font-medium">{c.nombre}</p>
                  <p className="text-xs text-muted-foreground">{c.codigo}</p>
                </TableCell>
                <TableCell>
                  <EstadoBadge estado={c.estado} />
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <Progress value={pct} className="flex-1" />
                    <span className="w-14 text-right text-xs tabular-nums">
                      {c.matriculas}/{c.capacidad}
                    </span>
                  </div>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </>
  )
}
