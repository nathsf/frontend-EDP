import { type CambiarPasswordInput, cambiarPasswordSchema } from '@escuela/shared'
import { zodResolver } from '@hookform/resolvers/zod'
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
import { PasswordInput } from '@/components/ui/input'
import { Alert, Field } from '@/components/ui/misc'
import { mensajeDeError } from '@/lib/api-client'
import { useCambiarPassword } from '../api'

/** Cambio de contraseña del usuario conectado (cualquier rol). */
export function DialogCambiarPassword({ onClose }: { onClose: () => void }) {
  const cambiar = useCambiarPassword()
  const form = useForm<CambiarPasswordInput>({
    resolver: zodResolver(cambiarPasswordSchema),
    defaultValues: { passwordActual: '', password: '', confirmarPassword: '' },
  })
  const { errors } = form.formState

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cambiar contraseña</DialogTitle>
          <p className="text-sm text-muted-foreground">
            Se cerrarán tus sesiones abiertas en otros dispositivos.
          </p>
        </DialogHeader>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={form.handleSubmit(({ passwordActual, password }) =>
            cambiar.mutate(
              { passwordActual, password },
              {
                onSuccess: () => {
                  toast.success('Contraseña actualizada')
                  onClose()
                },
              },
            ),
          )}
        >
          <Field
            label="Contraseña actual"
            htmlFor="password-actual"
            error={errors.passwordActual?.message}
          >
            <PasswordInput
              id="password-actual"
              autoComplete="current-password"
              autoFocus
              {...form.register('passwordActual')}
            />
          </Field>
          <Field
            label="Nueva contraseña"
            htmlFor="password-nueva"
            error={errors.password?.message}
            hint="Mínimo 8 caracteres, con letras y números"
          >
            <PasswordInput
              id="password-nueva"
              autoComplete="new-password"
              {...form.register('password')}
            />
          </Field>
          <Field
            label="Repite la nueva contraseña"
            htmlFor="password-confirmar"
            error={errors.confirmarPassword?.message}
          >
            <PasswordInput
              id="password-confirmar"
              autoComplete="new-password"
              {...form.register('confirmarPassword')}
            />
          </Field>
          {cambiar.isError && <Alert variant="destructive">{mensajeDeError(cambiar.error)}</Alert>}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="solid" disabled={cambiar.isPending}>
              {cambiar.isPending ? 'Guardando…' : 'Cambiar contraseña'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
