import { createFileRoute } from '@tanstack/react-router'
import { PageHeader } from '@/components/ui/misc'
import { AlertaClaseEnVivo } from '@/features/sesiones/components/alerta-clase'
import { Calendario } from '@/features/sesiones/components/calendario'

export const Route = createFileRoute('/estudiante/clases')({
  component: () => (
    <>
      <PageHeader
        title="Clases y calendario"
        description="Tus clases en vivo y evaluaciones, mes a mes. Elige un día para entrar a la clase o resolver lo que esté habilitado."
      />
      <AlertaClaseEnVivo />
      <Calendario rol="ESTUDIANTE" />
    </>
  ),
})
