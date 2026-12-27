import { type Programa, type ProgramaFormInput, programaFormSchema } from '@escuela/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { LayersIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input, Textarea } from '@/components/ui/input'
import { EmptyState, Field, PageHeader, Skeleton } from '@/components/ui/misc'
import { programasAdminQuery, useProgramas } from '@/features/cursos/api'
import { planesPagoQuery } from '@/features/pagos/api'
import { PlanPrograma } from '@/features/pagos/components/plan-programa'
import { mensajeDeError } from '@/lib/api-client'

export const Route = createFileRoute('/admin/programas')({ component: Programas })

function Programas() {
  const { data, isPending } = useQuery(programasAdminQuery)
  const { data: planes } = useQuery(planesPagoQuery)
  const { eliminar } = useProgramas()
  const [dialogo, setDialogo] = useState<{ programa?: Programa } | null>(null)

  return (
    <>
      <PageHeader
        title="Programas"
        description="Agrupan cursos relacionados, por ejemplo BIM 1 y BIM 2 dentro de la Especialización BIM. Cada curso se asigna a un programa desde su ficha."
        actions={
          <Button onClick={() => setDialogo({})}>
            <PlusIcon /> Nuevo programa
          </Button>
        }
      />
      {isPending ? (
        <Skeleton className="h-64" />
      ) : !data?.length ? (
        <EmptyState title="Aún no hay programas" description="Crea uno y asígnale cursos." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.map((p) => (
            <article key={p.idPrograma} className="marco flex flex-col p-5">
              <div className="flex items-start gap-3">
                <LayersIcon className="mt-0.5 size-6 shrink-0 text-primary" strokeWidth={1.1} />
                <div className="min-w-0 flex-1">
                  <h2 className="font-bold">{p.nombre}</h2>
                  {p.descripcion && <p className="mt-1 text-sm text-white/60">{p.descripcion}</p>}
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Editar ${p.nombre}`}
                  onClick={() => setDialogo({ programa: p })}
                >
                  <PencilIcon />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Eliminar ${p.nombre}`}
                  onClick={() =>
                    eliminar.mutate(p.idPrograma, {
                      onSuccess: () => toast.success('Programa eliminado'),
                      onError: (e) => toast.error(mensajeDeError(e)),
                    })
                  }
                >
                  <Trash2Icon />
                </Button>
              </div>
              <ul className="mt-4 space-y-1.5 border-t border-white/10 pt-4">
                {p.cursos.length === 0 && (
                  <li className="text-sm text-white/45">Sin cursos asignados.</li>
                )}
                {p.cursos.map((c) => (
                  <li key={c.idCurso} className="flex items-center gap-2 text-sm">
                    <span className="rounded-full bg-white px-2 py-0.5 font-display text-[10px] font-bold text-black">
                      {c.codigo}
                    </span>
                    <Link
                      to="/admin/cursos/$idCurso"
                      params={{ idCurso: c.idCurso }}
                      className="truncate hover:text-primary"
                    >
                      {c.nombre}
                    </Link>
                  </li>
                ))}
              </ul>
              <PlanPrograma
                programa={p}
                plan={planes?.find((x) => x.idPrograma === p.idPrograma)}
              />
            </article>
          ))}
        </div>
      )}
      {dialogo && <DialogPrograma programa={dialogo.programa} onClose={() => setDialogo(null)} />}
    </>
  )
}

function DialogPrograma({ programa, onClose }: { programa?: Programa; onClose: () => void }) {
  const { crear, editar } = useProgramas()
  const form = useForm<ProgramaFormInput>({
    resolver: zodResolver(programaFormSchema),
    defaultValues: { nombre: programa?.nombre ?? '', descripcion: programa?.descripcion ?? '' },
  })
  const { errors } = form.formState
  const pendiente = crear.isPending || editar.isPending
  const opciones = {
    onSuccess: () => {
      toast.success(programa ? 'Programa actualizado' : 'Programa creado')
      onClose()
    },
    onError: (e: unknown) => toast.error(mensajeDeError(e)),
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{programa ? 'Editar programa' : 'Nuevo programa'}</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={form.handleSubmit((d) =>
            programa
              ? editar.mutate({ ...d, idPrograma: programa.idPrograma }, opciones)
              : crear.mutate(d, opciones),
          )}
        >
          <Field label="Nombre" htmlFor="p-nombre" error={errors.nombre?.message}>
            <Input id="p-nombre" placeholder="Especialización BIM" {...form.register('nombre')} />
          </Field>
          <Field
            label="Descripción (opcional)"
            htmlFor="p-desc"
            error={errors.descripcion?.message}
          >
            <Textarea id="p-desc" rows={3} {...form.register('descripcion')} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="solid" disabled={pendiente}>
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
