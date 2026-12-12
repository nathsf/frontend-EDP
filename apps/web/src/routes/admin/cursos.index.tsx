import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { EstadoBadge } from '@/components/estado-badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { PageHeader, Skeleton } from '@/components/ui/misc'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cursosAdminQuery, useGuardarCurso, useMatricularEstudiantes } from '@/features/cursos/api'
import { FormCurso } from '@/features/cursos/components/form-curso'
import {
  SelectorEstudiantes,
  avisarResultadoMatricula,
} from '@/features/cursos/components/selector-estudiantes'
import { mensajeDeError } from '@/lib/api-client'
import { formatoFecha } from '@/lib/fechas'

export const Route = createFileRoute('/admin/cursos/')({ component: CursosAdmin })

function CursosAdmin() {
  const { data, isPending } = useQuery(cursosAdminQuery)
  const guardar = useGuardarCurso()
  const navigate = useNavigate()
  const [nuevo, setNuevo] = useState(false)
  const [seleccion, setSeleccion] = useState<number[]>([])
  const matricular = useMatricularEstudiantes()
  return (
    <>
      <PageHeader
        title="Cursos"
        description="Crea cursos en borrador, define requisitos y docentes, y publícalos."
        actions={
          <Button onClick={() => setNuevo(true)}>
            <PlusIcon /> Nuevo curso
          </Button>
        }
      />
      {isPending ? (
        <Skeleton className="h-64" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Curso</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Fechas</TableHead>
              <TableHead>Responsable</TableHead>
              <TableHead className="text-right">Matrículas</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.map((c) => (
              <TableRow key={c.idCurso}>
                <TableCell>
                  <Link
                    to="/admin/cursos/$idCurso"
                    params={{ idCurso: c.idCurso }}
                    className="font-medium hover:text-primary"
                  >
                    {c.nombre}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {c.codigo}
                    {c.prerrequisitos.length > 0 &&
                      ` · requiere ${c.prerrequisitos.map((p) => p.codigo).join(', ')}`}
                  </p>
                </TableCell>
                <TableCell>
                  <EstadoBadge estado={c.estado} />
                </TableCell>
                <TableCell className="text-xs">
                  {formatoFecha(c.fechaInicio + 'T17:00:00Z')} al{' '}
                  {formatoFecha(c.fechaFin + 'T17:00:00Z')}
                </TableCell>
                <TableCell className="text-sm">
                  {c.docentes.find((d) => d.esResponsable)?.nombreCompleto ?? (
                    <span className="text-warning">Sin asignar</span>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {c.matriculasActivas}/{c.capacidadMaxima}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Dialog open={nuevo} onOpenChange={setNuevo}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Nuevo curso</DialogTitle>
            <p className="text-sm text-muted-foreground">
              Se crea en borrador. Podrás publicarlo cuando tenga responsable, módulos y lecciones.
            </p>
          </DialogHeader>
          <FormCurso
            textoBoton="Crear curso"
            onCancel={() => setNuevo(false)}
            onSubmit={async (d) => {
              try {
                const c = await guardar.mutateAsync(d)
                setNuevo(false)
                toast.success('Curso creado en borrador')
                if (seleccion.length) {
                  await matricular
                    .mutateAsync({ idCurso: c.idCurso, idsEstudiantes: seleccion })
                    .then(avisarResultadoMatricula)
                    .catch((e) => toast.error(mensajeDeError(e)))
                  setSeleccion([])
                }
                navigate({ to: '/admin/cursos/$idCurso', params: { idCurso: c.idCurso } })
              } catch (e) {
                toast.error(mensajeDeError(e))
              }
            }}
          >
            <details className="rounded-lg border border-white/12 p-4 open:pb-5">
              <summary className="cursor-pointer text-sm font-medium">
                Matricular estudiantes ahora (opcional)
                {seleccion.length > 0 && (
                  <span className="ml-2 text-primary">{seleccion.length} seleccionados</span>
                )}
              </summary>
              <div className="mt-3">
                <SelectorEstudiantes seleccion={seleccion} onChange={setSeleccion} />
              </div>
            </details>
          </FormCurso>
        </DialogContent>
      </Dialog>
    </>
  )
}
