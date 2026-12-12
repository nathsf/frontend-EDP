import { TimerIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatoDuracion } from '@/lib/fechas'
import { cn } from '@/lib/utils'

/** Cuenta regresiva hasta `fin`. Llama a `alTerminar` una sola vez. */
export function Temporizador({ fin, alTerminar }: { fin: number; alTerminar: () => void }) {
  const [restante, setRestante] = useState(() => (fin - Date.now()) / 1000)
  const llamado = useRef(false)
  useEffect(() => {
    const id = setInterval(() => {
      const r = (fin - Date.now()) / 1000
      setRestante(r)
      if (r <= 0 && !llamado.current) {
        llamado.current = true
        alTerminar()
      }
    }, 500)
    return () => clearInterval(id)
  }, [fin, alTerminar])
  const poco = restante < 120
  return (
    <div
      role="timer"
      aria-live={poco ? 'assertive' : 'off'}
      className={cn(
        'inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-display text-sm font-bold tabular-nums',
        poco ? 'border-destructive/60 text-destructive' : 'border-primary/60 text-primary',
      )}
    >
      <TimerIcon className="size-4" />
      {formatoDuracion(restante)}
    </div>
  )
}
