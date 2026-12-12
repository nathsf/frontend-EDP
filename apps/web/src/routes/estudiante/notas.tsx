import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { EstadoBadge } from '@/components/estado-badge'
import { EmptyState, PageHeader, Skeleton } from '@/components/ui/misc'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { misIntentosQuery } from '@/features/evaluaciones/api'
import { misMatriculasQuery } from '@/features/matriculas/api'
import { formatoFecha, formatoFechaHora } from '@/lib/fechas'

export const Route = createFileRoute('/estudiante/notas')({ component: Notas })

function Notas() {
  const { data: matriculas, isPending } = useQuery(misMatriculasQuery)
  const { data: intentos } = useQuery(misIntentosQuery)
  return (
    <>
      <PageHeader
        title="Mis notas"
        description="Nota final por curso y resultados de tus evaluaciones."
      />
      <h2 className="mb-3 text-lg font-bold">Por curso</h2>
      {isPending ? (
        <Skeleton className="h-32" />
      ) : !matriculas?.length ? (
        <EmptyState title="Aún no tienes notas" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Curso</TableHead>
              <TableHead>Matrícula</TableHead>
              <TableHead>Resultado</TableHead>
              <TableHead className="text-right">Nota final</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {matriculas.map((m) => (
              <TableRow key={m.idMatricula}>
                <TableCell>
                  <p className="font-medium">{m.curso.nombre}</p>
                  <p className="text-xs text-muted-foreground">
                    {m.curso.codigo} · desde {formatoFecha(m.fechaMatricula)}
                  </p>
                </TableCell>
                <TableCell>
                  <EstadoBadge estado={m.estado} />
                </TableCell>
                <TableCell>
                  <EstadoBadge estado={m.resultado} />
                </TableCell>
                <TableCell className="text-right font-display text-lg font-bold tabular-nums">
                  {m.notaFinal ?? '—'}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <h2 className="mt-10 mb-3 text-lg font-bold">Evaluaciones</h2>
      {!intentos?.length ? (
        <p className="text-sm text-muted-foreground">Todavía no rendiste evaluaciones.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Evaluación</TableHead>
              <TableHead>Intento</TableHead>
              <TableHead>Entregado</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="text-right">Puntaje</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {intentos.map((i) => (
              <TableRow key={i.idIntento}>
                <TableCell>
                  <p className="font-medium">{i.evaluacion}</p>
                  <p className="text-xs text-muted-foreground">{i.curso}</p>
                </TableCell>
                <TableCell>{i.numeroIntento}</TableCell>
                <TableCell>{formatoFechaHora(i.fechaEntrega)}</TableCell>
                <TableCell>
                  <EstadoBadge estado={i.estado} />
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {i.puntajeObtenido === null ? (
                    <span className="text-muted-foreground">Por calificar</span>
                  ) : (
                    <span
                      className={
                        i.puntajeObtenido >= i.notaMinima
                          ? 'font-medium text-success'
                          : 'font-medium text-destructive'
                      }
                    >
                      {i.puntajeObtenido} / {i.puntajeMaximo}
                    </span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  )
}
