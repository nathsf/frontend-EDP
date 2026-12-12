import { createFileRoute } from '@tanstack/react-router'
import { PageHeader } from '@/components/ui/misc'
import { AlertaClaseEnVivo } from '@/features/sesiones/components/alerta-clase'
import { Calendario } from '@/features/sesiones/components/calendario'

export const Route = createFileRoute('/docente/calendario')({
  component: () => (
    <>
      <PageHeader
        title="Calendario"
        description="Tus clases en vivo y evaluaciones de todos tus cursos, mes a mes. Elige un día para ver el detalle."
      />
      <AlertaClaseEnVivo />
      <Calendario rol="DOCENTE" />
    </>
  ),
})
