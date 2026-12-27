import { type EventoAgenda, etiqueta, etiquetaEnviada } from '@escuela/shared'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  ClipboardCheckIcon,
  ExternalLinkIcon,
  VideoIcon,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/misc'
import { diaLima, formatoFechaHora, formatoHora, sumarDias } from '@/lib/fechas'
import { cn } from '@/lib/utils'
import { agendaQuery } from '../api'

type Rol = 'ESTUDIANTE' | 'DOCENTE'

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
]
/** Minutos antes del inicio desde los que se puede entrar a la clase. */
const APERTURA_CLASE_MIN = 30

/** Semanas completas (lunes a domingo) que cubren el mes. */
function semanasDelMes(anio: number, mes: number): string[] {
  const primero = `${anio}-${String(mes + 1).padStart(2, '0')}-01`
  const diaSemana = (new Date(Date.UTC(anio, mes, 1)).getUTCDay() + 6) % 7 // 0 = lunes
  const diasMes = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate()
  const inicio = sumarDias(primero, -diaSemana)
  return Array.from({ length: Math.ceil((diaSemana + diasMes) / 7) * 7 }, (_, i) =>
    sumarDias(inicio, i),
  )
}

const hora24 = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** Días en que aparece un evento: la clase en su día; la evaluación, cada día que está abierta. */
function diasDelEvento(e: EventoAgenda): string[] {
  const ini = diaLima(e.inicio)
  if (e.tipo === 'CLASE') return [ini]
  const fin = diaLima(e.fin)
  const dias: string[] = []
  for (let d = ini; d <= fin && dias.length < 62; d = sumarDias(d, 1)) dias.push(d)
  return dias
}

function useAhora() {
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setAhora(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [])
  return ahora
}

/**
 * Calendario mensual de clases en vivo y evaluaciones del usuario.
 * Al elegir un día se listan sus eventos con la acción que corresponde: entrar a la clase,
 * resolver la evaluación (estudiante) o abrirla y calificar (docente).
 */
export function Calendario({ rol }: { rol: Rol }) {
  const ahora = useAhora()
  const hoy = diaLima(new Date(ahora))
  const [mes, setMes] = useState(() => {
    const [y, m] = hoy.split('-').map(Number)
    return { anio: y!, mes: m! - 1 }
  })
  const [seleccion, setSeleccion] = useState(hoy)
  const dias = useMemo(() => semanasDelMes(mes.anio, mes.mes), [mes])
  const { data, isPending } = useQuery(agendaQuery(dias[0]!, dias[dias.length - 1]!))

  const porDia = useMemo(() => {
    const mapa = new Map<string, EventoAgenda[]>()
    for (const e of data ?? []) {
      for (const d of diasDelEvento(e)) mapa.set(d, [...(mapa.get(d) ?? []), e])
    }
    return mapa
  }, [data])

  const mover = (n: number) => {
    const fecha = new Date(Date.UTC(mes.anio, mes.mes + n, 1))
    setMes({ anio: fecha.getUTCFullYear(), mes: fecha.getUTCMonth() })
  }
  const irAHoy = () => {
    const [y, m] = hoy.split('-').map(Number)
    setMes({ anio: y!, mes: m! - 1 })
    setSeleccion(hoy)
  }
  const prefijoMes = `${mes.anio}-${String(mes.mes + 1).padStart(2, '0')}`
  const eventosDia = porDia.get(seleccion) ?? []

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <section className="marco p-4 sm:p-6">
        <header className="mb-4 flex flex-wrap items-center gap-3">
          <h2 className="mr-auto font-display text-xl font-bold">
            {MESES[mes.mes]} <span className="font-normal text-white/55">{mes.anio}</span>
          </h2>
          <Button variant="ghost" size="sm" onClick={irAHoy}>
            Hoy
          </Button>
          <div className="flex">
            <Button size="icon" variant="ghost" aria-label="Mes anterior" onClick={() => mover(-1)}>
              <ChevronLeftIcon />
            </Button>
            <Button size="icon" variant="ghost" aria-label="Mes siguiente" onClick={() => mover(1)}>
              <ChevronRightIcon />
            </Button>
          </div>
        </header>

        <div className="grid grid-cols-7 border-b border-white/10 pb-2 text-center text-[11px] font-semibold tracking-[0.12em] text-white/45 uppercase">
          {DIAS.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-7 gap-1" role="grid" aria-label="Días del mes">
          {dias.map((d) => {
            const eventos = porDia.get(d) ?? []
            const clases = eventos.filter((e) => e.tipo === 'CLASE')
            const evaluaciones = eventos.filter((e) => e.tipo === 'EVALUACION')
            // Las evaluaciones abiertas varios días solo se rotulan el día que abren, el que cierran
            // y el día en que el estudiante las envió;
            // los días intermedios llevan una línea fina y aparecen en el detalle del día.
            const hitos = evaluaciones.filter(
              (e) => diaLima(e.inicio) === d || diaLima(e.fin) === d || enviadaEl(e) === d,
            )
            const etiquetas = [...clases, ...hitos]
            const fueraDeMes = !d.startsWith(prefijoMes)
            const activo = d === seleccion
            const enVivo = clases.some((c) => claseAbierta(c, ahora))
            return (
              <button
                key={d}
                type="button"
                role="gridcell"
                aria-selected={activo}
                aria-label={`${Number(d.slice(8))} de ${MESES[Number(d.slice(5, 7)) - 1]}: ${clases.length} clases, ${evaluaciones.length} evaluaciones`}
                onClick={() => setSeleccion(d)}
                className={cn(
                  'flex min-h-16 flex-col items-start rounded-lg border p-1.5 text-left transition-colors sm:min-h-24 sm:p-2',
                  activo
                    ? 'border-primary bg-primary/[0.08]'
                    : 'border-transparent hover:border-white/20 hover:bg-white/[0.03]',
                  fueraDeMes && 'opacity-35',
                )}
              >
                <span
                  className={cn(
                    'flex size-7 items-center justify-center rounded-full text-sm tabular-nums',
                    d === hoy && 'bg-primary font-bold text-black',
                  )}
                >
                  {Number(d.slice(8))}
                </span>
                {/* En pantallas chicas solo puntos; en grandes, etiquetas cortas (el detalle va a la derecha). */}
                <span className="mt-auto flex flex-wrap gap-1 sm:hidden">
                  {clases.length > 0 && <span className="size-1.5 rounded-full bg-primary" />}
                  {hitos.some((e) => !e.fechaEntrega) && (
                    <span className="size-1.5 rounded-full bg-white" />
                  )}
                  {hitos.some((e) => e.fechaEntrega) && (
                    <CircleCheckIcon className="size-3 text-success" />
                  )}
                  {evaluaciones.length > hitos.length && hitos.length === 0 && (
                    <span className="mt-0.5 h-px w-3 bg-white/40" />
                  )}
                </span>
                <span className="mt-1 hidden w-full flex-col gap-1 sm:flex">
                  {clases.slice(0, 3).map((c) => (
                    <span
                      key={`c${c.id}`}
                      className={cn(
                        'flex items-center gap-1 truncate rounded px-1.5 py-0.5 text-[10px] leading-tight',
                        enVivo && claseAbierta(c, ahora)
                          ? 'bg-primary text-black'
                          : 'border border-primary/50 text-primary',
                      )}
                    >
                      <VideoIcon className="size-3 shrink-0" strokeWidth={1.5} />
                      <span className="truncate">
                        {hora24.format(new Date(c.inicio))}
                        <span className="hidden 2xl:inline"> {c.codigoCurso}</span>
                      </span>
                    </span>
                  ))}
                  {hitos.slice(0, Math.max(0, 3 - clases.length)).map((e) => (
                    <span
                      key={`e${e.id}`}
                      title={e.fechaEntrega ? etiquetaEnviada(e.tipoEvaluacion) : undefined}
                      className={cn(
                        'flex items-center gap-1 truncate rounded border px-1.5 py-0.5 text-[10px] leading-tight',
                        e.fechaEntrega
                          ? 'border-success/50 text-success'
                          : 'border-white/30 text-white/80',
                      )}
                    >
                      {e.fechaEntrega ? (
                        <CircleCheckIcon className="size-3 shrink-0" />
                      ) : (
                        <ClipboardCheckIcon className="size-3 shrink-0" strokeWidth={1.5} />
                      )}
                      {enviadaEl(e) === d ? (
                        <span className="truncate">Enviada</span>
                      ) : (
                        <span className="truncate">
                          {diaLima(e.fin) === d ? 'Cierra' : 'Abre'}
                          <span className="hidden 2xl:inline"> {etiqueta(e.tipoEvaluacion)}</span>
                        </span>
                      )}
                    </span>
                  ))}
                  {etiquetas.length > 3 && (
                    <span className="px-1 text-[10px] text-white/50">
                      +{etiquetas.length - 3} más
                    </span>
                  )}
                  {evaluaciones.length > hitos.length && (
                    <span
                      className="h-px w-full bg-white/35"
                      title={`${evaluaciones.length - hitos.length} evaluación abierta`}
                    />
                  )}
                </span>
              </button>
            )
          })}
        </div>
        <footer className="mt-4 flex flex-wrap gap-4 text-xs text-white/55">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-primary" /> Clase en vivo
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-white" /> Evaluación (abre o cierra)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-px w-4 bg-white/50" /> Evaluación abierta ese día
          </span>
          {rol === 'ESTUDIANTE' && (
            <span className="flex items-center gap-1.5">
              <CircleCheckIcon className="size-3 text-success" /> Evaluación enviada
            </span>
          )}
        </footer>
      </section>

      <section aria-live="polite">
        <h2 className="font-display text-lg font-bold first-letter:uppercase">
          {new Date(`${seleccion}T17:00:00Z`).toLocaleDateString('es-PE', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            timeZone: 'America/Lima',
          })}
        </h2>
        <p className="mb-4 text-sm text-white/50">
          {seleccion === hoy ? 'Hoy · ' : ''}
          {eventosDia.length === 0
            ? 'Sin clases ni evaluaciones'
            : `${eventosDia.length} ${eventosDia.length === 1 ? 'actividad' : 'actividades'}`}
        </p>
        {isPending ? (
          <Skeleton className="h-40" />
        ) : eventosDia.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/15 p-5 text-sm text-white/55">
            Elige un día marcado en el calendario para ver sus clases y evaluaciones.
          </p>
        ) : (
          <ul className="space-y-3">
            {eventosDia.map((e) => (
              <li key={`${e.tipo}${e.id}`}>
                {e.tipo === 'CLASE' ? (
                  <TarjetaClase evento={e} rol={rol} ahora={ahora} />
                ) : (
                  <TarjetaEvaluacion evento={e} rol={rol} ahora={ahora} dia={seleccion} />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

type Clase = Extract<EventoAgenda, { tipo: 'CLASE' }>
type Evaluacion = Extract<EventoAgenda, { tipo: 'EVALUACION' }>

/** Día en que el estudiante envió su último intento, o null si no envió ninguno. */
function enviadaEl(e: Evaluacion) {
  return e.fechaEntrega ? diaLima(e.fechaEntrega) : null
}

function claseAbierta(c: Clase, ahora: number) {
  if (c.estado === 'FINALIZADA' || c.estado === 'CANCELADA') return false
  const ini = new Date(c.inicio).getTime()
  return ahora >= ini - APERTURA_CLASE_MIN * 60_000 && ahora <= new Date(c.fin).getTime()
}

function TarjetaClase({ evento: c, rol, ahora }: { evento: Clase; rol: Rol; ahora: number }) {
  const abierta = claseAbierta(c, ahora)
  const enVivo = abierta && (c.estado === 'EN_CURSO' || ahora >= new Date(c.inicio).getTime())
  const terminada = c.estado === 'FINALIZADA' || ahora > new Date(c.fin).getTime()
  return (
    <article
      className={cn(
        'rounded-xl border bg-card p-4',
        abierta ? 'border-primary/70' : 'border-white/12',
      )}
    >
      <div className="flex items-center gap-2 text-xs">
        <VideoIcon className="size-4 text-primary" strokeWidth={1.25} />
        <span className="font-semibold tracking-[0.1em] text-primary uppercase">
          {enVivo ? 'En vivo ahora' : abierta ? 'Por iniciar' : 'Clase en vivo'}
        </span>
        <span className="ml-auto rounded-full bg-white px-2 py-0.5 font-display text-[10px] font-bold text-black">
          {c.codigoCurso}
        </span>
      </div>
      <h3 className="mt-2 font-bold">{c.titulo}</h3>
      <p className="text-sm text-white/55">
        {c.curso} · {formatoHora(c.inicio)} a {formatoHora(c.fin)}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {abierta ? (
          <Button variant="solid" size="sm" asChild>
            <a href={c.enlace} target="_blank" rel="noreferrer">
              Ingresar a la clase <ExternalLinkIcon />
            </a>
          </Button>
        ) : terminada ? (
          c.urlGrabacion ? (
            <Button size="sm" variant="outline" asChild>
              <Link
                to={rol === 'DOCENTE' ? '/docente/cursos/$idCurso' : '/estudiante/cursos/$idCurso'}
                params={{ idCurso: c.idCurso }}
                search={{ tab: rol === 'DOCENTE' ? 'sesiones' : 'clases' }}
              >
                Ver grabación
              </Link>
            </Button>
          ) : (
            <span className="text-xs text-white/45">Clase finalizada</span>
          )
        ) : (
          <span className="text-xs text-white/45">
            El enlace se habilita {APERTURA_CLASE_MIN} min antes del inicio
          </span>
        )}
        {rol === 'DOCENTE' && (
          <Button size="sm" variant="ghost" asChild>
            <Link
              to="/docente/cursos/$idCurso"
              params={{ idCurso: c.idCurso }}
              search={{ tab: 'sesiones' }}
            >
              Asistencia
            </Link>
          </Button>
        )}
      </div>
    </article>
  )
}

function TarjetaEvaluacion({
  evento: e,
  rol,
  ahora,
  dia,
}: {
  evento: Evaluacion
  rol: Rol
  ahora: number
  dia: string
}) {
  const ini = new Date(e.inicio).getTime()
  const fin = new Date(e.fin).getTime()
  const abierta = e.estado === 'PUBLICADA' && ahora >= ini && ahora <= fin
  const cierraEseDia = diaLima(e.fin) === dia

  let estado: { texto: string; variante: React.ComponentProps<typeof Badge>['variant'] }
  if (e.fechaEntrega) estado = { texto: etiquetaEnviada(e.tipoEvaluacion), variante: 'success' }
  else if (e.estado === 'BORRADOR') estado = { texto: 'Borrador', variante: 'muted' }
  else if (e.estado === 'CERRADA' || ahora > fin) estado = { texto: 'Cerrada', variante: 'muted' }
  else if (ahora < ini) estado = { texto: 'Próxima', variante: 'outline' }
  else estado = { texto: 'Habilitada', variante: 'default' }

  return (
    <article
      className={cn(
        'rounded-xl border bg-card p-4',
        e.disponible ? 'border-white/60' : 'border-white/12',
      )}
    >
      <div className="flex items-center gap-2 text-xs">
        <ClipboardCheckIcon className="size-4 text-white/80" strokeWidth={1.25} />
        <span className="font-semibold tracking-[0.1em] text-white/80 uppercase">
          {etiqueta(e.tipoEvaluacion)}
        </span>
        <Badge variant={estado.variante} className="ml-1">
          {e.fechaEntrega && <CircleCheckIcon className="size-3.5" />}
          {estado.texto}
        </Badge>
        <span className="ml-auto rounded-full bg-white px-2 py-0.5 font-display text-[10px] font-bold text-black">
          {e.codigoCurso}
        </span>
      </div>
      <h3 className="mt-2 font-bold">{e.titulo}</h3>
      <p className="text-sm text-white/55">{e.curso}</p>
      {e.fechaEntrega && (
        <p className="mt-1 text-xs text-success">
          Fecha de envío: {formatoFechaHora(e.fechaEntrega)}
        </p>
      )}
      <p className="mt-1 text-xs text-white/45">
        {ahora < ini ? `Se habilita el ${formatoFechaHora(e.inicio)} · ` : ''}
        {cierraEseDia
          ? `Cierra hoy a las ${formatoHora(e.fin)}`
          : `Cierra el ${formatoFechaHora(e.fin)}`}
        {e.duracionMinutos ? ` · ${e.duracionMinutos} min` : ''}
        {rol === 'ESTUDIANTE' && e.intentosUsados !== null
          ? ` · intentos ${e.intentosUsados}/${e.intentosPermitidos}`
          : ''}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {rol === 'ESTUDIANTE' ? (
          e.disponible ? (
            <Button variant={e.fechaEntrega ? 'outline' : 'solid'} size="sm" asChild>
              <Link to="/estudiante/evaluaciones/$idEvaluacion" params={{ idEvaluacion: e.id }}>
                {e.fechaEntrega ? 'Resolver otro intento' : 'Resolver ahora'}
              </Link>
            </Button>
          ) : (
            <Button variant="outline" size="sm" asChild>
              <Link to="/estudiante/evaluaciones/$idEvaluacion" params={{ idEvaluacion: e.id }}>
                Ver detalle
              </Link>
            </Button>
          )
        ) : (
          <>
            <Button variant={abierta ? 'outline' : 'ghost'} size="sm" asChild>
              <Link to="/docente/evaluaciones/$idEvaluacion" params={{ idEvaluacion: e.id }}>
                {e.estado === 'BORRADOR' ? 'Terminar y publicar' : 'Abrir evaluación'}
              </Link>
            </Button>
            {!!e.porCalificar && (
              <Button variant="solid" size="sm" asChild>
                <Link to="/docente/por-calificar">Calificar ({e.porCalificar})</Link>
              </Button>
            )}
          </>
        )}
      </div>
    </article>
  )
}
