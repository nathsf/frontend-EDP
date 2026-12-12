import type { Certificado } from '@escuela/shared'
import { DownloadIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'

/** Descarga el certificado en PDF. pdf-lib se carga solo al pulsar, para no pesar en el resto de la app. */
export function BotonPdf({
  certificado,
  variant = 'default',
}: {
  certificado: Certificado
  variant?: React.ComponentProps<typeof Button>['variant']
}) {
  const [generando, setGenerando] = useState(false)
  return (
    <Button
      size="sm"
      variant={variant}
      disabled={generando}
      onClick={async () => {
        setGenerando(true)
        try {
          const { descargarCertificadoPdf } = await import('../pdf')
          await descargarCertificadoPdf(certificado)
        } catch {
          toast.error('No se pudo generar el PDF. Inténtalo de nuevo.')
        } finally {
          setGenerando(false)
        }
      }}
    >
      <DownloadIcon /> {generando ? 'Generando…' : 'PDF'}
    </Button>
  )
}
