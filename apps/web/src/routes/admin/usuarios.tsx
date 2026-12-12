import {
  type CrearUsuarioInput,
  ESTADOS_USUARIO,
  type EstadoUsuario,
  ROLES,
  crearUsuarioSchema,
  etiqueta,
} from '@escuela/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { EstadoBadge } from '@/components/estado-badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input, NativeSelect } from '@/components/ui/input'
import { Field, PageHeader, Skeleton } from '@/components/ui/misc'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { tiposDocumentoQuery } from '@/features/auth/api'
import { useCambiarEstadoUsuario, useCrearUsuario, usuariosQuery } from '@/features/usuarios/api'
import { mensajeDeError } from '@/lib/api-client'
import { formatoFechaHora } from '@/lib/fechas'

export const Route = createFileRoute('/admin/usuarios')({
  validateSearch: z.object({
    buscar: z.string().optional().catch(undefined),
    rol: z.enum(ROLES).optional().catch(undefined),
  }),
  component: Usuarios,
})

function Usuarios() {
  const filtros = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data, isPending } = useQuery(usuariosQuery(filtros))
  const { data: tipos } = useQuery(tiposDocumentoQuery)
  const cambiarEstado = useCambiarEstadoUsuario()
  const [nuevo, setNuevo] = useState(false)

  return (
    <>
      <PageHeader
        title="Usuarios y docentes"
        description="Crea cuentas de docentes y administradores, y bloquea o reactiva cuentas."
        actions={
          <Button onClick={() => setNuevo(true)}>
            <PlusIcon /> Nuevo usuario
          </Button>
        }
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <Input
          placeholder="Buscar por nombre, correo o documento"
          defaultValue={filtros.buscar}
          className="sm:max-w-sm"
          onChange={(e) =>
            navigate({
              search: (s) => ({ ...s, buscar: e.target.value || undefined }),
              replace: true,
            })
          }
        />
        <NativeSelect
          className="sm:w-48"
          value={filtros.rol ?? ''}
          onChange={(e) =>
            navigate({
              search: (s) => ({ ...s, rol: (e.target.value || undefined) as typeof filtros.rol }),
            })
          }
          aria-label="Rol"
        >
          <option value="">Todos los roles</option>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {etiqueta(r)}
            </option>
          ))}
        </NativeSelect>
      </div>
      {isPending ? (
        <Skeleton className="h-64" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Rol</TableHead>
              <TableHead>Documento</TableHead>
              <TableHead>Último acceso</TableHead>
              <TableHead>Estado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.map((u) => (
              <TableRow key={u.idUsuario}>
                <TableCell>
                  <p className="font-medium">
                    {u.nombres} {u.apellidos}
                  </p>
                  <p className="text-xs text-muted-foreground">{u.correo}</p>
                </TableCell>
                <TableCell>{u.roles.map(etiqueta).join(', ')}</TableCell>
                <TableCell className="tabular-nums">
                  {u.numeroDocumento
                    ? `${tipos?.find((t) => t.idTipoDocumento === u.idTipoDocumento)?.codigo ?? ''} ${u.numeroDocumento}`
                    : '—'}
                </TableCell>
                <TableCell className="text-xs">{formatoFechaHora(u.ultimoAcceso)}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <EstadoBadge estado={u.estado} />
                    <NativeSelect
                      aria-label={`Cambiar estado de ${u.nombres}`}
                      className="h-7 w-28 text-xs"
                      value={u.estado}
                      onChange={(e) =>
                        cambiarEstado.mutate(
                          { idUsuario: u.idUsuario, estado: e.target.value as EstadoUsuario },
                          { onError: (er) => toast.error(mensajeDeError(er)) },
                        )
                      }
                    >
                      {ESTADOS_USUARIO.map((s) => (
                        <option key={s} value={s}>
                          {etiqueta(s)}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {nuevo && <DialogNuevoUsuario onClose={() => setNuevo(false)} />}
    </>
  )
}

function DialogNuevoUsuario({ onClose }: { onClose: () => void }) {
  const crear = useCrearUsuario()
  const { data: tipos } = useQuery(tiposDocumentoQuery)
  const form = useForm<CrearUsuarioInput>({
    resolver: zodResolver(crearUsuarioSchema),
    defaultValues: {
      nombres: '',
      apellidos: '',
      correo: '',
      rol: 'DOCENTE',
      idTipoDocumento: 1,
      numeroDocumento: '',
      especialidad: '',
      password: '',
    },
  })
  const { errors } = form.formState
  const rol = form.watch('rol')
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Nuevo usuario</DialogTitle>
          <p className="text-sm text-muted-foreground">
            Se crea la cuenta con su rol y, si es docente o estudiante, su perfil.
          </p>
        </DialogHeader>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={form.handleSubmit((d) =>
            crear.mutate(d, {
              onSuccess: () => {
                toast.success('Usuario creado')
                onClose()
              },
              onError: (e) => toast.error(mensajeDeError(e)),
            }),
          )}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombres" htmlFor="nombres" error={errors.nombres?.message}>
              <Input id="nombres" {...form.register('nombres')} />
            </Field>
            <Field label="Apellidos" htmlFor="apellidos" error={errors.apellidos?.message}>
              <Input id="apellidos" {...form.register('apellidos')} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
            <Field label="Correo" htmlFor="correo" error={errors.correo?.message}>
              <Input id="correo" type="email" {...form.register('correo')} />
            </Field>
            <Field label="Rol" htmlFor="rol">
              <NativeSelect id="rol" {...form.register('rol')}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {etiqueta(r)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-[140px_1fr]">
            <Field label="Documento" htmlFor="tipo" error={errors.idTipoDocumento?.message}>
              <NativeSelect
                id="tipo"
                {...form.register('idTipoDocumento', {
                  setValueAs: (v) => (v === '' || v == null ? null : Number(v)),
                })}
              >
                <option value="">Ninguno</option>
                {tipos?.map((t) => (
                  <option key={t.idTipoDocumento} value={t.idTipoDocumento}>
                    {t.codigo}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Número" htmlFor="numero" error={errors.numeroDocumento?.message}>
              <Input id="numero" {...form.register('numeroDocumento')} />
            </Field>
          </div>
          {rol === 'DOCENTE' && (
            <Field label="Especialidad" htmlFor="especialidad">
              <Input
                id="especialidad"
                placeholder="Por ejemplo: Modelado BIM y Revit"
                {...form.register('especialidad')}
              />
            </Field>
          )}
          <Field
            label="Contraseña inicial"
            htmlFor="password"
            error={errors.password?.message}
            hint="La persona podrá cambiarla al ingresar"
          >
            <Input id="password" type="text" autoComplete="off" {...form.register('password')} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="solid" disabled={crear.isPending}>
              Crear usuario
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
