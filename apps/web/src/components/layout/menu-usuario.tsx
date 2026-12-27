import { etiqueta } from '@escuela/shared'
import { useNavigate } from '@tanstack/react-router'
import { ChevronDownIcon, KeyRoundIcon, LogOutIcon, UserIcon } from 'lucide-react'
import { useState } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { DialogCambiarPassword } from '@/features/auth/components/dialog-cambiar-password'
import { sesion, useUsuario } from '@/features/auth/sesion'
import { inicioDe, rolPrincipal } from '@/lib/permisos'

export function MenuUsuario() {
  const usuario = useUsuario()
  const navigate = useNavigate()
  const [cambiarClave, setCambiarClave] = useState(false)
  if (!usuario) return null
  const iniciales = `${usuario.nombres[0] ?? ''}${usuario.apellidos[0] ?? ''}`.toUpperCase()
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger className="flex items-center gap-2 rounded-md px-1.5 py-1 text-sm outline-none hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-ring">
          <span className="grid size-8 place-items-center rounded-full border border-primary/60 font-display text-xs font-bold text-primary">
            {iniciales}
          </span>
          <span className="hidden text-left leading-tight sm:block">
            <span className="block font-medium">{usuario.nombres}</span>
            <span className="block text-xs text-muted-foreground">
              {etiqueta(rolPrincipal(usuario))}
            </span>
          </span>
          <ChevronDownIcon className="size-4 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>
            <span className="block">{`${usuario.nombres} ${usuario.apellidos}`}</span>
            <span className="block text-xs font-normal text-muted-foreground">
              {usuario.correo}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {usuario.roles.includes('ESTUDIANTE') && (
            <DropdownMenuItem onSelect={() => navigate({ to: '/estudiante/perfil' })}>
              <UserIcon /> Mi perfil
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => setCambiarClave(true)}>
            <KeyRoundIcon /> Cambiar contraseña
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => navigate({ to: inicioDe(usuario) })}>
            Ir a mi panel
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={async () => {
              await sesion.cerrar()
              navigate({ to: '/login' })
            }}
          >
            <LogOutIcon /> Cerrar sesión
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {cambiarClave && <DialogCambiarPassword onClose={() => setCambiarClave(false)} />}
    </>
  )
}
