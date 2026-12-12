import { useQuery } from '@tanstack/react-query'
import { ExternalLinkIcon, RadioIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { formatoHora } from '@/lib/fechas'
import { misSesionesQuery } from '../api'

/** Minutos antes del inicio desde los que se avisa la clase. */
const AVISO_MIN = 30

/**
 * Alerta de clase en vivo activa o por iniciar, con botón para entrar directo.
 * Se muestra a estudiantes y docentes en su inicio y en la página del curso.
 */
export function AlertaClaseEnVivo({ idCurso }: { idCurso?: number }) {
  const { data } = useQuery({ ...misSesionesQuery, refetchInterval: 60_000 })
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setAhora(Date.now()), 15_000)
    return () => clearInterval(id)
  }, [])

  const proximas =
    data?.filter((s) => {
      if (idCurso && s.idCurso !== idCurso) return false
      if (s.estado === 'CANCELADA' || s.estado === 'FINALIZADA') return false
      const ini = new Date(s.fechaInicio).getTime()
      const fin = new Date(s.fechaFin).getTime()
      return ahora >= ini - AVISO_MIN * 60_000 && ahora <= fin
    }) ?? []
  if (!proximas.length) return null

  return (
    <div className="mb-6 space-y-3" aria-live="polite">
      {proximas.map((s) => {
        const ini = new Date(s.fechaInicio).getTime()
        const enVivo = s.estado === 'EN_CURSO' || ahora >= ini
        const faltan = Math.max(1, Math.ceil((ini - ahora) / 60_000))
        return (
          <div
            key={s.idSesion}
            role="alert"
            className="flex flex-col gap-4 rounded-xl border border-primary/70 bg-primary/[0.07] px-5 py-4 sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-3.5">
              <span className="relative mt-1 flex size-3 shrink-0">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60" />
                <span className="relative inline-flex size-3 rounded-full bg-primary" />
              </span>
              <div>
                <p className="flex items-center gap-1.5 text-xs font-semibold tracking-[0.12em] text-primary uppercase">
                  <RadioIcon className="size-3.5" strokeWidth={1.5} />
                  {enVivo ? 'Clase en vivo ahora' : `Empieza en ${faltan} min`}
                </p>
                <p className="mt-1 font-display font-bold">{s.titulo}</p>
                <p className="text-sm text-white/60">
                  {s.curso} · {formatoHora(s.fechaInicio)} a {formatoHora(s.fechaFin)}
                </p>
              </div>
            </div>
            <Button variant="solid" asChild className="sm:ml-auto">
              <a href={s.enlace} target="_blank" rel="noreferrer">
                Ingresar a la clase <ExternalLinkIcon />
              </a>
            </Button>
          </div>
        )
      })}
    </div>
  )
}
