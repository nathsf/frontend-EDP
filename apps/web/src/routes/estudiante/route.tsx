import { createFileRoute } from '@tanstack/react-router'
import {
  AwardIcon,
  BookOpenIcon,
  ClipboardListIcon,
  UserIcon,
  CalendarDaysIcon,
  WalletIcon,
} from 'lucide-react'
import { LayoutApp } from '@/components/layout/layout-app'
import { exigirRol } from '@/lib/guards'

export const Route = createFileRoute('/estudiante')({
  beforeLoad: exigirRol('ESTUDIANTE'),
  component: () => (
    <LayoutApp
      titulo="Estudiante"
      items={[
        { to: '/estudiante', label: 'Mis cursos', icon: BookOpenIcon, exact: true },
        { to: '/estudiante/clases', label: 'Clases y calendario', icon: CalendarDaysIcon },
        { to: '/estudiante/notas', label: 'Mis notas', icon: ClipboardListIcon },
        { to: '/estudiante/pagos', label: 'Mis pagos', icon: WalletIcon },
        { to: '/estudiante/certificados', label: 'Certificados', icon: AwardIcon },
        { to: '/estudiante/perfil', label: 'Perfil y documento', icon: UserIcon },
      ]}
    />
  ),
})
