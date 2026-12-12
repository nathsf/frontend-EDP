import type { Rol } from '@escuela/shared'
import type { ReactNode } from 'react'
import { useUsuario } from '@/features/auth/sesion'

const TEXTO: Record<Rol, { titulo: string; detalle: string }> = {
  ESTUDIANTE: {
    titulo: 'Bienvenido a tu aula virtual',
    detalle:
      'Aquí están tus cursos, tus clases en vivo y tus evaluaciones. Continúa donde te quedaste.',
  },
  DOCENTE: {
    titulo: 'Bienvenido a tu aula virtual docente',
    detalle:
      'Prepara el contenido de tus cursos, dicta tus clases en vivo y califica a tus estudiantes.',
  },
  ADMIN: {
    titulo: 'Bienvenido a la administración del aula virtual',
    detalle: 'Gestiona cursos, programas, usuarios, matrículas y certificados de la escuela.',
  },
}

/** Saludo de bienvenida del aula virtual, distinto para cada rol. */
export function Bienvenida({ rol, acciones }: { rol: Rol; acciones?: ReactNode }) {
  const usuario = useUsuario()
  const t = TEXTO[rol]
  const hora = Number(
    new Intl.DateTimeFormat('es-PE', {
      hour: 'numeric',
      hour12: false,
      timeZone: 'America/Lima',
    }).format(new Date()),
  )
  const saludo = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches'
  return (
    <section className="marco fondo-circuito-suave relative mb-8 overflow-hidden px-6 py-7 sm:px-9">
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="pildora text-xs">Aula virtual</span>
          <p className="mt-4 text-sm text-white/60">
            {saludo}, {usuario?.nombres}
          </p>
          <h1 className="mt-1 text-2xl leading-tight font-bold sm:text-[1.9rem]">{t.titulo}</h1>
          <p className="mt-2 max-w-2xl text-white/70">{t.detalle}</p>
        </div>
        {acciones && <div className="flex shrink-0 gap-2">{acciones}</div>}
      </div>
    </section>
  )
}
