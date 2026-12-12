import { type RegistroInput, registroSchema } from '@escuela/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { Input, NativeSelect } from '@/components/ui/input'
import { Alert, Field } from '@/components/ui/misc'
import { tiposDocumentoQuery, useRegistro } from '@/features/auth/api'
import { MarcoAuth } from '@/features/auth/components/marco-auth'
import { mensajeDeError } from '@/lib/api-client'
import { soloInvitados } from '@/lib/guards'

export const Route = createFileRoute('/registro')({
  beforeLoad: soloInvitados,
  component: Registro,
})

function Registro() {
  const navigate = useNavigate()
  const registro = useRegistro()
  const { data: tipos } = useQuery(tiposDocumentoQuery)
  const form = useForm<RegistroInput>({
    resolver: zodResolver(registroSchema),
    defaultValues: {
      nombres: '',
      apellidos: '',
      correo: '',
      password: '',
      confirmarPassword: '',
      idTipoDocumento: null,
      numeroDocumento: '',
    },
  })
  const { errors } = form.formState
  const idTipo = form.watch('idTipoDocumento')
  const tipo = tipos?.find((t) => t.idTipoDocumento === idTipo)

  const onSubmit = form.handleSubmit(async (datos) => {
    await registro.mutateAsync(datos)
    navigate({ to: '/estudiante' })
  })

  return (
    <MarcoAuth
      titulo="Crear cuenta"
      descripcion="Regístrate como estudiante para matricularte en los cursos."
      pie={
        <>
          ¿Ya tienes cuenta?{' '}
          <Link to="/login" className="text-primary underline-offset-4 hover:underline">
            Inicia sesión
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="grid gap-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombres" htmlFor="nombres" error={errors.nombres?.message}>
            <Input id="nombres" autoComplete="given-name" {...form.register('nombres')} />
          </Field>
          <Field label="Apellidos" htmlFor="apellidos" error={errors.apellidos?.message}>
            <Input id="apellidos" autoComplete="family-name" {...form.register('apellidos')} />
          </Field>
        </div>
        <Field label="Correo" htmlFor="correo" error={errors.correo?.message}>
          <Input id="correo" type="email" autoComplete="email" {...form.register('correo')} />
        </Field>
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
          <Field
            label="Número"
            htmlFor="numero"
            error={errors.numeroDocumento?.message}
            hint={
              tipo
                ? `Hasta ${tipo.longitudMaxima} caracteres`
                : 'Lo necesitas para recibir tu certificado'
            }
          >
            <Input
              id="numero"
              inputMode="numeric"
              maxLength={tipo?.longitudMaxima ?? 20}
              {...form.register('numeroDocumento')}
            />
          </Field>
        </div>
        <Field
          label="Contraseña"
          htmlFor="password"
          error={errors.password?.message}
          hint="Mínimo 8 caracteres, con letras y números"
        >
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            {...form.register('password')}
          />
        </Field>
        <Field
          label="Repite la contraseña"
          htmlFor="confirmar"
          error={errors.confirmarPassword?.message}
        >
          <Input
            id="confirmar"
            type="password"
            autoComplete="new-password"
            {...form.register('confirmarPassword')}
          />
        </Field>
        {registro.isError && <Alert variant="destructive">{mensajeDeError(registro.error)}</Alert>}
        <Button type="submit" variant="solid" className="h-11" disabled={registro.isPending}>
          {registro.isPending ? 'Creando cuenta…' : 'Crear cuenta'}
        </Button>
      </form>
    </MarcoAuth>
  )
}
