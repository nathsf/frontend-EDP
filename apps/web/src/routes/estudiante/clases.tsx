import { createFileRoute } from '@tanstack/react-router'
import { PageHeader } from '@/components/ui/misc'
import { ProximasClases } from '@/features/sesiones/components/proximas-clases'

export const Route = createFileRoute('/estudiante/clases')({
  component: () => (
    <div className="max-w-2xl">
      <PageHeader
        title="Clases en vivo"
        description="Tus próximas sesiones. Las grabaciones están en la pestaña Clases de cada curso."
      />
      <ProximasClases limite={20} />
    </div>
  ),
})
