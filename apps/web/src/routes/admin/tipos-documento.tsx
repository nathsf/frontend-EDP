import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { PageHeader, Skeleton } from '@/components/ui/misc'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { tiposDocumentoAdminQuery, useCambiarTipoDocumento } from '@/features/auth/api'
import { mensajeDeError } from '@/lib/api-client'

export const Route = createFileRoute('/admin/tipos-documento')({ component: Tipos })

const CONSULTA: Record<string, string> = { DNI: 'RENIEC', RUC10: 'SUNAT', RUC20: 'SUNAT' }

function Tipos() {
  const { data, isPending } = useQuery(tiposDocumentoAdminQuery)
  const cambiar = useCambiarTipoDocumento()

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Tipos de documento"
        description="Solo los tipos habilitados aparecen en el registro, el perfil y la creación de usuarios. Inhabilitar un tipo no cambia a quienes ya lo usan."
      />
      {isPending ? (
        <Skeleton className="h-40" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Código</TableHead>
              <TableHead>Nombre</TableHead>
              <TableHead className="text-right">Longitud</TableHead>
              <TableHead>Validación</TableHead>
              <TableHead className="text-right">Usuarios</TableHead>
              <TableHead className="text-right">Habilitado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.map((t) => (
              <TableRow key={t.idTipoDocumento} className={t.activo ? '' : 'text-white/45'}>
                <TableCell className="font-display font-bold">{t.codigo}</TableCell>
                <TableCell>{t.nombre}</TableCell>
                <TableCell className="text-right tabular-nums">{t.longitudMaxima}</TableCell>
                <TableCell>
                  {CONSULTA[t.codigo] ? (
                    <Badge variant="outline">{CONSULTA[t.codigo]}</Badge>
                  ) : (
                    <span className="text-white/40">Manual</span>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">{t.usuarios}</TableCell>
                <TableCell className="text-right">
                  <Switch
                    aria-label={`${t.activo ? 'Inhabilitar' : 'Habilitar'} ${t.codigo}`}
                    checked={t.activo}
                    disabled={cambiar.isPending}
                    onCheckedChange={(activo) =>
                      cambiar.mutate(
                        { idTipoDocumento: t.idTipoDocumento, activo },
                        {
                          onSuccess: () =>
                            toast.success(`${t.codigo} ${activo ? 'habilitado' : 'inhabilitado'}`),
                          onError: (e) => toast.error(mensajeDeError(e)),
                        },
                      )
                    }
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  )
}
