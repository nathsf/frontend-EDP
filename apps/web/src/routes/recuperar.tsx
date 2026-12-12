import { type RecuperarInput, recuperarSchema } from '@escuela/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Alert, Field } from '@/components/ui/misc'
import { useRecuperar } from '@/features/auth/api'
import { MarcoAuth } from '@/features/auth/components/marco-auth'
import { mensajeDeError } from '@/lib/api-client'

export const Route = createFileRoute('/recuperar')({ component: Recuperar })

function Recuperar() {
  const recuperar = useRecuperar()
  const form = useForm<RecuperarInput>({
    resolver: zodResolver(recuperarSchema),
    defaultValues: { correo: '' },
  })
  return (
    <MarcoAuth
      titulo="Recuperar contraseña"
      descripcion="Te enviaremos un enlace para crear una nueva contraseña."
      pie={
        <Link to="/login" className="text-primary underline-offset-4 hover:underline">
          Volver a iniciar sesión
        </Link>
      }
    >
      {recuperar.isSuccess ? (
        <Alert>
          Si el correo está registrado, te llegará un enlace en unos minutos. Revisa también la
          carpeta de spam.
        </Alert>
      ) : (
        <form
          onSubmit={form.handleSubmit((d) => recuperar.mutate(d))}
          className="grid gap-4"
          noValidate
        >
          <Field label="Correo" htmlFor="correo" error={form.formState.errors.correo?.message}>
            <Input id="correo" type="email" autoComplete="email" {...form.register('correo')} />
          </Field>
          {recuperar.isError && (
            <Alert variant="destructive">{mensajeDeError(recuperar.error)}</Alert>
          )}
          <Button type="submit" variant="solid" className="h-11" disabled={recuperar.isPending}>
            Enviar enlace
          </Button>
        </form>
      )}
    </MarcoAuth>
  )
}
