import { type LoginInput, loginSchema } from '@escuela/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Alert, Field } from '@/components/ui/misc'
import { useLogin } from '@/features/auth/api'
import { MarcoAuth } from '@/features/auth/components/marco-auth'
import { USAR_MOCK, mensajeDeError } from '@/lib/api-client'
import { soloInvitados } from '@/lib/guards'
import { inicioDe } from '@/lib/permisos'
import { PASSWORD_DEMO } from '@/mocks/datos'

export const Route = createFileRoute('/login')({
  validateSearch: z.object({ redirect: z.string().optional().catch(undefined) }),
  beforeLoad: soloInvitados,
  component: Login,
})

const CUENTAS_DEMO = [
  ['Estudiante', 'estudiante@escueladigital.pe'],
  ['Docente', 'docente@escueladigital.pe'],
  ['Admin', 'admin@escueladigital.pe'],
] as const

function Login() {
  const { redirect } = Route.useSearch()
  const navigate = useNavigate()
  const login = useLogin()
  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { correo: '', password: '' },
  })
  const { errors } = form.formState

  const onSubmit = form.handleSubmit(async (datos) => {
    const { usuario } = await login.mutateAsync(datos)
    // Solo se aceptan redirecciones internas.
    const destino =
      redirect?.startsWith('/') && !redirect.startsWith('//') ? redirect : inicioDe(usuario)
    navigate({ to: destino })
  })

  return (
    <MarcoAuth
      titulo="Iniciar sesión"
      descripcion="Entra a tu aula virtual."
      pie={
        <>
          ¿No tienes cuenta?{' '}
          <Link to="/registro" className="text-primary underline-offset-4 hover:underline">
            Crear cuenta
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="grid gap-4" noValidate>
        <Field label="Correo" htmlFor="correo" error={errors.correo?.message}>
          <Input
            id="correo"
            type="email"
            autoComplete="email"
            aria-invalid={!!errors.correo}
            {...form.register('correo')}
          />
        </Field>
        <Field label="Contraseña" htmlFor="password" error={errors.password?.message}>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            aria-invalid={!!errors.password}
            {...form.register('password')}
          />
        </Field>
        <div className="-mt-1 text-right">
          <Link to="/recuperar" className="text-sm text-white/60 hover:text-white">
            ¿Olvidaste tu contraseña?
          </Link>
        </div>
        {login.isError && <Alert variant="destructive">{mensajeDeError(login.error)}</Alert>}
        <Button type="submit" variant="solid" className="h-11" disabled={login.isPending}>
          {login.isPending ? 'Ingresando…' : 'Ingresar'}
        </Button>
      </form>

      {USAR_MOCK && (
        <div className="mt-7 border-t border-white/10 pt-5">
          <p className="text-xs text-white/50">Cuentas de prueba (contraseña {PASSWORD_DEMO})</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {CUENTAS_DEMO.map(([rol, correo]) => (
              <Button
                key={rol}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  form.setValue('correo', correo)
                  form.setValue('password', PASSWORD_DEMO)
                }}
              >
                {rol}
              </Button>
            ))}
          </div>
        </div>
      )}
    </MarcoAuth>
  )
}
