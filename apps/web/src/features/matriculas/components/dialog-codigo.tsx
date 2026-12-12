import { MailCheckIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Alert, Field } from '@/components/ui/misc'
import { USAR_MOCK, mensajeDeError } from '@/lib/api-client'
import { type CodigoEnviado, useCambiarEstadoMatricula, useSolicitarCodigo } from '../api'

export interface AccionMatricula {
  idMatricula: number
  estado: 'SUSPENDIDA' | 'RETIRADA'
  estudiante: string
  curso: string
}

const TEXTO = {
  SUSPENDIDA: { titulo: 'Suspender matrícula', boton: 'Suspender', hecho: 'Matrícula suspendida' },
  RETIRADA: {
    titulo: 'Retirar del curso',
    boton: 'Retirar',
    hecho: 'Estudiante retirado del curso',
  },
}

/**
 * Suspender o retirar una matrícula pide un código de 6 dígitos enviado al correo del administrador.
 * Se solicita al abrir el diálogo y se puede reenviar.
 */
export function DialogCodigoMatricula({
  accion,
  onClose,
}: {
  accion: AccionMatricula
  onClose: () => void
}) {
  const solicitar = useSolicitarCodigo()
  const cambiar = useCambiarEstadoMatricula()
  const [envio, setEnvio] = useState<CodigoEnviado | null>(null)
  const [codigo, setCodigo] = useState('')
  const pedido = useRef(false)
  const t = TEXTO[accion.estado]

  const pedir = () =>
    solicitar.mutate(`${accion.estado}:${accion.idMatricula}`, {
      onSuccess: (r) => {
        setEnvio(r)
        setCodigo('')
        if (r.codigoSimulado) {
          toast.info(`Correo simulado: tu código es ${r.codigoSimulado}`, { duration: 15000 })
        }
      },
    })

  useEffect(() => {
    // Evita pedir dos códigos con el doble montaje de StrictMode.
    if (pedido.current) return
    pedido.current = true
    pedir()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const confirmar = (e: React.FormEvent) => {
    e.preventDefault()
    cambiar.mutate(
      { idMatricula: accion.idMatricula, estado: accion.estado, codigo },
      {
        onSuccess: () => {
          toast.success(t.hecho)
          onClose()
        },
      },
    )
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t.titulo}</DialogTitle>
          <p className="text-sm text-muted-foreground">
            {accion.estudiante} · {accion.curso}
          </p>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={confirmar} noValidate>
          {solicitar.isError ? (
            <Alert variant="destructive">{mensajeDeError(solicitar.error)}</Alert>
          ) : (
            <div className="flex gap-3 rounded-lg border border-white/12 p-4 text-sm">
              <MailCheckIcon className="size-6 shrink-0 text-primary" strokeWidth={1.1} />
              <p className="text-white/75">
                {envio ? (
                  <>
                    Enviamos un código de verificación a <strong>{envio.enviadoA}</strong>. Vence en{' '}
                    {envio.expiraEnMinutos} minutos.
                  </>
                ) : (
                  'Enviando el código a tu correo…'
                )}
              </p>
            </div>
          )}
          <Field label="Código de 6 dígitos" htmlFor="codigo">
            <Input
              id="codigo"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              autoFocus
              className="text-center font-display text-lg tracking-[0.5em]"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))}
            />
          </Field>
          {USAR_MOCK && envio?.codigoSimulado && (
            <p className="text-xs text-white/40">
              Modo demo: el correo no se envía; el código aparece en el aviso de la esquina.
            </p>
          )}
          {cambiar.isError && <Alert variant="destructive">{mensajeDeError(cambiar.error)}</Alert>}
          <DialogFooter className="items-center sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={solicitar.isPending}
              onClick={pedir}
            >
              Reenviar código
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={codigo.length !== 6 || cambiar.isPending}
            >
              {t.boton}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
