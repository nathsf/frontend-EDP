import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { PageHeader, Skeleton } from '@/components/ui/misc'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { tiposDocumentoQuery } from '@/features/auth/api'

export const Route = createFileRoute('/admin/tipos-documento')({ component: Tipos })

function Tipos() {
  const { data, isPending } = useQuery(tiposDocumentoQuery)
  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Tipos de documento"
        description="Catálogo usado en el registro y en los certificados. La longitud máxima valida el número ingresado."
      />
      {isPending ? (
        <Skeleton className="h-40" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Código</TableHead>
              <TableHead>Nombre</TableHead>
              <TableHead className="text-right">Longitud máxima</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.map((t) => (
              <TableRow key={t.idTipoDocumento}>
                <TableCell className="font-display font-bold">{t.codigo}</TableCell>
                <TableCell>{t.nombre}</TableCell>
                <TableCell className="text-right tabular-nums">{t.longitudMaxima}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  )
}
