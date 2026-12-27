import { createFileRoute } from '@tanstack/react-router'
import { BookOpenIcon, CalendarDaysIcon, ClipboardCheckIcon, InboxIcon } from 'lucide-react'
import { LayoutApp } from '@/components/layout/layout-app'
import { exigirRol } from '@/lib/guards'

export const Route = createFileRoute('/docente')({
  beforeLoad: exigirRol('DOCENTE'),
  component: () => (
    <LayoutApp
      titulo="Docente"
      items={[
        { to: '/docente', label: 'Mis cursos', icon: BookOpenIcon, exact: true },
        { to: '/docente/calendario', label: 'Calendario', icon: CalendarDaysIcon },
        { to: '/docente/asistencias', label: 'Asistencias', icon: ClipboardCheckIcon },
        { to: '/docente/por-calificar', label: 'Por calificar', icon: InboxIcon },
      ]}
    />
  ),
})
