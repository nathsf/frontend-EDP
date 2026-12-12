import { type PerfilInput, perfilSchema } from '@escuela/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input, NativeSelect } from '@/components/ui/input'
import { Alert, Field, PageHeader } from '@/components/ui/misc'
import { tiposDocumentoQuery, useActualizarPerfil } from '@/features/auth/api'
import { useUsuario } from '@/features/auth/sesion'
import { mensajeDeError } from '@/lib/api-client'

export const Route = createFileRoute('/estudiante/perfil')({ component: Perfil })

function Perfil() {
  const usuario = useUsuario()!
  const { data: tipos } = useQuery(tiposDocumentoQuery)
  const actualizar = useActualizarPerfil()
  const form = useForm<PerfilInput>({
    resolver: zodResolver(perfilSchema),
    defaultValues: {
      nombres: usuario.nombres,
      apellidos: usuario.apellidos,
      telefono: usuario.telefono ?? '',
      idTipoDocumento: usuario.idTipoDocumento,
      numeroDocumento: usuario.numeroDocumento ?? '',
    },
  })
  const { errors } = form.formState
  const tipo = tipos?.find((t) => t.idTipoDocumento === form.watch('idTipoDocumento'))

  return (
    <div className="max-w-2xl">
      <PageHeader title="Perfil y documento" description={usuario.correo} />
      <form
        className="marco grid gap-5 p-6 sm:p-8"
        noValidate
        onSubmit={form.handleSubmit((d) =>
          actualizar.mutate(d, { onSuccess: () => toast.success('Datos guardados') }),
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
        <Field label="Teléfono" htmlFor="telefono">
          <Input id="telefono" type="tel" {...form.register('telefono')} />
        </Field>
        <div>
          <div className="grid gap-4 sm:grid-cols-[160px_1fr]">
            <Field label="Tipo de documento" htmlFor="tipo" error={errors.idTipoDocumento?.message}>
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
            <Field
              label="Número"
              htmlFor="numero"
              error={errors.numeroDocumento?.message}
              hint={tipo?.nombre}
            >
              <Input
                id="numero"
                maxLength={tipo?.longitudMaxima ?? 20}
                {...form.register('numeroDocumento')}
              />
            </Field>
          </div>
          <p className="mt-2 text-xs text-white/45">
            El certificado guarda una copia de tu nombre y documento al emitirse; revisa que estén
            bien escritos.
          </p>
        </div>
        {actualizar.isError && (
          <Alert variant="destructive">{mensajeDeError(actualizar.error)}</Alert>
        )}
        <div>
          <Button type="submit" variant="solid" disabled={actualizar.isPending}>
            Guardar cambios
          </Button>
        </div>
      </form>
    </div>
  )
}
