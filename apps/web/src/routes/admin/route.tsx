import { createFileRoute } from '@tanstack/react-router'
import {
  AwardIcon,
  BookOpenIcon,
  ClipboardCheckIcon,
  ClipboardListIcon,
  IdCardIcon,
  LayersIcon,
  LayoutDashboardIcon,
  UsersIcon,
  WalletIcon,
} from 'lucide-react'
import { LayoutApp } from '@/components/layout/layout-app'
import { exigirRol } from '@/lib/guards'

export const Route = createFileRoute('/admin')({
  beforeLoad: exigirRol('ADMIN'),
  component: () => (
    <LayoutApp
      titulo="Administración"
      items={[
        { to: '/admin', label: 'Panel y reportes', icon: LayoutDashboardIcon, exact: true },
        { to: '/admin/usuarios', label: 'Usuarios y docentes', icon: UsersIcon },
        { to: '/admin/programas', label: 'Programas', icon: LayersIcon },
        { to: '/admin/cursos', label: 'Cursos', icon: BookOpenIcon },
        { to: '/admin/matriculas', label: 'Matrículas', icon: ClipboardListIcon },
        { to: '/admin/asistencias', label: 'Asistencias', icon: ClipboardCheckIcon },
        { to: '/admin/pagos', label: 'Pagos', icon: WalletIcon },
        { to: '/admin/certificados', label: 'Certificados', icon: AwardIcon },
        { to: '/admin/tipos-documento', label: 'Tipos de documento', icon: IdCardIcon },
      ]}
    />
  ),
})
