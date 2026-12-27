import type { ConceptoPago } from '@escuela/shared'
import { useQuery } from '@tanstack/react-query'
import type { ComponentProps } from 'react'
import { NativeSelect } from '@/components/ui/input'
import { cursosAdminQuery, programasAdminQuery } from '@/features/cursos/api'

/** Identifica un programa o un curso en un <select> o en la URL: "PROGRAMA-1", "CURSO-3". */
export const claveConcepto = ({ tipo, id }: ConceptoPago) => `${tipo}-${id}`

/** Lista de programas y cursos (menos los cancelados) a los que se les puede cobrar. */
export function SelectConcepto({
  vacio,
  value,
  onChange,
  ...props
}: Omit<ComponentProps<typeof NativeSelect>, 'value' | 'onChange' | 'children'> & {
  vacio: string
  value: string
  onChange: (clave: string) => void
}) {
  const { data: programas } = useQuery(programasAdminQuery)
  const { data: cursos } = useQuery(cursosAdminQuery)
  return (
    <NativeSelect {...props} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{vacio}</option>
      <optgroup label="Programas">
        {programas?.map((p) => (
          <option key={p.idPrograma} value={claveConcepto({ tipo: 'PROGRAMA', id: p.idPrograma })}>
            {p.nombre}
          </option>
        ))}
      </optgroup>
      <optgroup label="Cursos">
        {cursos
          ?.filter((c) => c.estado !== 'CANCELADO')
          .map((c) => (
            <option key={c.idCurso} value={claveConcepto({ tipo: 'CURSO', id: c.idCurso })}>
              {c.nombre}
            </option>
          ))}
      </optgroup>
    </NativeSelect>
  )
}
