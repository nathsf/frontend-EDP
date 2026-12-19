import { type PerfilInput, perfilSchema } from '@escuela/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { createFileRoute } from '@tanstack/react-router'
import { KeyRoundIcon } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Alert, Field, PageHeader } from '@/components/ui/misc'
import { useActualizarPerfil } from '@/features/auth/api'
import { DialogCambiarPassword } from '@/features/auth/components/dialog-cambiar-password'
import { CampoDocumento, ID_DNI } from '@/features/auth/components/campo-documento'
import { useUsuario } from '@/features/auth/sesion'
import { mensajeDeError } from '@/lib/api-client'

export const Route = createFileRoute('/estudiante/perfil')({ component: Perfil })

function Perfil() {
  const usuario = useUsuario()!
  const actualizar = useActualizarPerfil()
  const form = useForm<PerfilInput>({
    resolver: zodResolver(perfilSchema),
    defaultValues: {
      nombres: usuario.nombres,
      apellidos: usuario.apellidos,
      telefono: usuario.telefono ?? '',
      // Se muestra el tipo registrado; si no tiene, se propone DNI.
      idTipoDocumento: usuario.idTipoDocumento ?? ID_DNI,
      razonSocial: usuario.razonSocial ?? '',
      numeroDocumento: usuario.numeroDocumento ?? '',
    },
  })
  const { errors } = form.formState
  const [cambiarClave, setCambiarClave] = useState(false)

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
          <CampoDocumento form={form} idTipoActual={usuario.idTipoDocumento} />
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

      <section className="marco mt-6 flex flex-wrap items-center gap-4 p-6 sm:p-8">
        <KeyRoundIcon className="size-7 text-primary" strokeWidth={1.1} />
        <div className="mr-auto">
          <h2 className="font-bold">Contraseña</h2>
          <p className="text-sm text-white/55">Cámbiala cuando quieras; necesitas la actual.</p>
        </div>
        <Button variant="outline" onClick={() => setCambiarClave(true)}>
          Cambiar contraseña
        </Button>
      </section>
      {cambiarClave && <DialogCambiarPassword onClose={() => setCambiarClave(false)} />}
    </div>
  )
}
