import {
  type Curso,
  type CursoFormInput,
  MODALIDADES_CURSO,
  NIVELES_CURSO,
  cursoFormSchema,
  etiqueta,
} from '@escuela/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { programasAdminQuery } from '../api'
import { Button } from '@/components/ui/button'
import { Input, NativeSelect, Textarea } from '@/components/ui/input'
import { Field } from '@/components/ui/misc'

export function FormCurso({
  curso,
  onSubmit,
  textoBoton = 'Guardar',
  onCancel,
  children,
}: {
  /** Contenido extra antes de los botones (por ejemplo, estudiantes a matricular). */
  children?: React.ReactNode
  curso?: Curso
  onSubmit: (d: CursoFormInput) => Promise<unknown>
  textoBoton?: string
  onCancel?: () => void
}) {
  const form = useForm<CursoFormInput>({
    resolver: zodResolver(cursoFormSchema),
    defaultValues: curso
      ? {
          codigo: curso.codigo,
          nombre: curso.nombre,
          descripcion: curso.descripcion ?? '',
          nivel: curso.nivel,
          modalidad: curso.modalidad,
          duracionHoras: curso.duracionHoras,
          capacidadMaxima: curso.capacidadMaxima,
          notaAprobatoria: curso.notaAprobatoria,
          fechaInicio: curso.fechaInicio,
          fechaFin: curso.fechaFin,
          idPrograma: curso.programa?.idPrograma ?? null,
        }
      : {
          codigo: '',
          nombre: '',
          nivel: 'BASICO',
          modalidad: 'SINCRONO',
          idPrograma: null,
          duracionHoras: 24,
          capacidadMaxima: 30,
          notaAprobatoria: 11,
          fechaInicio: '',
          fechaFin: '',
        },
  })
  const { errors, isSubmitting } = form.formState
  const { data: programas } = useQuery(programasAdminQuery)
  const num = { valueAsNumber: true }
  return (
    <form className="grid gap-4" noValidate onSubmit={form.handleSubmit(onSubmit)}>
      <div className="grid gap-4 sm:grid-cols-[160px_1fr]">
        <Field label="Código" htmlFor="codigo" error={errors.codigo?.message}>
          <Input
            id="codigo"
            className="uppercase"
            {...form.register('codigo', { setValueAs: (v: string) => v.toUpperCase() })}
          />
        </Field>
        <Field label="Nombre" htmlFor="nombre" error={errors.nombre?.message}>
          <Input id="nombre" {...form.register('nombre')} />
        </Field>
      </div>
      <Field
        label="Programa (módulo padre)"
        htmlFor="programa"
        hint="Agrupa cursos hermanos, por ejemplo BIM 1 y BIM 2 en Especialización BIM."
      >
        {/* Se espera a tener los programas para que el valor guardado quede seleccionado. */}
        {programas ? (
          <NativeSelect
            id="programa"
            {...form.register('idPrograma', {
              setValueAs: (v) => (v === '' || v == null ? null : Number(v)),
            })}
          >
            <option value="">Sin programa</option>
            {programas.map((p) => (
              <option key={p.idPrograma} value={p.idPrograma}>
                {p.nombre}
              </option>
            ))}
          </NativeSelect>
        ) : (
          <NativeSelect id="programa" disabled>
            <option>Cargando…</option>
          </NativeSelect>
        )}
      </Field>
      <Field label="Descripción" htmlFor="descripcion">
        <Textarea id="descripcion" rows={3} {...form.register('descripcion')} />
      </Field>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Field label="Nivel" htmlFor="nivel">
          <NativeSelect id="nivel" {...form.register('nivel')}>
            {NIVELES_CURSO.map((n) => (
              <option key={n} value={n}>
                {etiqueta(n)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Modalidad" htmlFor="modalidad">
          <NativeSelect id="modalidad" {...form.register('modalidad')}>
            {MODALIDADES_CURSO.map((n) => (
              <option key={n} value={n}>
                {etiqueta(n)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Horas" htmlFor="horas" error={errors.duracionHoras?.message}>
          <Input id="horas" type="number" min={1} {...form.register('duracionHoras', num)} />
        </Field>
        <Field label="Cupo" htmlFor="cupo" error={errors.capacidadMaxima?.message}>
          <Input id="cupo" type="number" min={1} {...form.register('capacidadMaxima', num)} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Field label="Nota aprobatoria" htmlFor="nota" error={errors.notaAprobatoria?.message}>
          <Input
            id="nota"
            type="number"
            step="0.5"
            min={0}
            max={20}
            {...form.register('notaAprobatoria', num)}
          />
        </Field>
        <Field label="Inicio" htmlFor="inicio" error={errors.fechaInicio?.message}>
          <Input id="inicio" type="date" {...form.register('fechaInicio')} />
        </Field>
        <Field label="Fin" htmlFor="fin" error={errors.fechaFin?.message}>
          <Input id="fin" type="date" {...form.register('fechaFin')} />
        </Field>
      </div>
      {children}
      <div className="flex justify-end gap-2 pt-1">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button type="submit" variant="solid" disabled={isSubmitting}>
          {textoBoton}
        </Button>
      </div>
    </form>
  )
}
