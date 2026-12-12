import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { toast } from 'sonner'
import { EstadoBadge } from '@/components/estado-badge'
import { Button } from '@/components/ui/button'
import { PageHeader, Skeleton } from '@/components/ui/misc'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { certificadosAdminQuery, useAccionesCertificado } from '@/features/certificados/api'
import { matriculasAdminQuery } from '@/features/matriculas/api'
import { BotonPdf } from '@/features/certificados/components/boton-pdf'
import { mensajeDeError } from '@/lib/api-client'
import { formatoFecha } from '@/lib/fechas'

export const Route = createFileRoute('/admin/certificados')({ component: CertificadosAdmin })

function CertificadosAdmin() {
  const { data, isPending } = useQuery(certificadosAdminQuery)
  const { data: matriculas } = useQuery(matriculasAdminQuery({ estado: 'FINALIZADA' }))
  const { anular, emitir } = useAccionesCertificado()
  const onError = (e: unknown) => toast.error(mensajeDeError(e))
  const sinCertificado =
    matriculas?.filter(
      (m) =>
        m.resultado === 'APROBADO' &&
        !data?.some((c) => c.idMatricula === m.idMatricula && c.estado === 'EMITIDO'),
    ) ?? []

  return (
    <>
      <PageHeader
        title="Certificados"
        description="Se emiten solos al aprobar. Aquí puedes anular uno con datos errados y volver a emitirlo."
      />
      {sinCertificado.length > 0 && (
        <section className="mb-8 rounded-xl border border-warning/35 p-5">
          <h2 className="font-bold text-warning">Aprobados sin certificado vigente</h2>
          <p className="mt-1 text-sm text-white/60">
            Suele pasar cuando el alumno no tenía documento registrado o el certificado se anuló.
          </p>
          <ul className="mt-3 divide-y divide-white/8">
            {sinCertificado.map((m) => (
              <li
                key={m.idMatricula}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5"
              >
                <span className="text-sm">
                  {m.estudiante} · <span className="text-white/55">{m.curso.nombre}</span>
                </span>
                <Button
                  size="sm"
                  onClick={() =>
                    emitir.mutate(m.idMatricula, {
                      onSuccess: () => toast.success('Certificado emitido'),
                      onError,
                    })
                  }
                >
                  Emitir
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {isPending ? (
        <Skeleton className="h-64" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Código</TableHead>
              <TableHead>Estudiante</TableHead>
              <TableHead>Curso</TableHead>
              <TableHead>Emisión</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.map((c) => (
              <TableRow key={c.idCertificado}>
                <TableCell>
                  <Link
                    to="/validar-certificado"
                    search={{ codigo: c.codigoValidacion }}
                    className="font-mono text-xs tracking-wider hover:text-primary"
                  >
                    {c.codigoValidacion}
                  </Link>
                </TableCell>
                <TableCell>
                  <p className="font-medium">{c.nombreEstudiante}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.tipoDocumento} {c.numeroDocumento}
                  </p>
                </TableCell>
                <TableCell className="text-sm">{c.curso}</TableCell>
                <TableCell className="text-xs">{formatoFecha(c.fechaEmision)}</TableCell>
                <TableCell>
                  <EstadoBadge estado={c.estado} />
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    <BotonPdf certificado={c} variant="ghost" />
                    {c.estado === 'EMITIDO' && (
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() =>
                          anular.mutate(c.idCertificado, {
                            onSuccess: () => toast.success('Certificado anulado'),
                            onError,
                          })
                        }
                      >
                        Anular
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  )
}
