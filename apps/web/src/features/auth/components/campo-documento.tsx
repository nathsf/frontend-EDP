import type { ConsultaDocumento } from '@escuela/shared'
import { useQuery } from '@tanstack/react-query'
import { BadgeCheckIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { UseFormReturn } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input, NativeSelect } from '@/components/ui/input'
import { Field } from '@/components/ui/misc'
import { USAR_MOCK, mensajeDeError } from '@/lib/api-client'
import { DOCUMENTOS_DEMO } from '@/mocks/padrones'
import { tiposDocumentoQuery, useConsultaDocumento } from '../api'

/** Id del DNI en tipos_documento: es el tipo que se propone por defecto. */
export const ID_DNI = 1

const CONSULTABLES: Record<string, 'RENIEC' | 'SUNAT'> = {
  DNI: 'RENIEC',
  RUC10: 'SUNAT',
  RUC20: 'SUNAT',
}

/**
 * Tipo y número de documento, con consulta a RENIEC (DNI) o SUNAT (RUC10/RUC20).
 * Al validar, completa nombres, apellidos y razón social del formulario.
 * Espera un formulario con los campos idTipoDocumento, numeroDocumento, nombres, apellidos y razonSocial.
 */
export function CampoDocumento({
  form,
  idTipoActual,
}: {
  // Cada pantalla tiene más campos; aquí solo se usan los del documento.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  form: UseFormReturn<any>
  /** Tipo con el que ya está registrado el usuario: se muestra aunque esté inhabilitado. */
  idTipoActual?: number | null
}) {
  const { data: tipos } = useQuery(tiposDocumentoQuery)
  const consulta = useConsultaDocumento()
  const [validado, setValidado] = useState<ConsultaDocumento | null>(null)
  const { errors } = form.formState
  const idTipo = form.watch('idTipoDocumento') as number | null
  const tipo = tipos?.find((t) => t.idTipoDocumento === idTipo)
  const fuente = tipo ? CONSULTABLES[tipo.codigo] : undefined
  // Si el número cambia o se limpia, la validación anterior ya no aplica.
  const numeroActual = String(form.watch('numeroDocumento') ?? '').trim()
  const vigente = validado?.numero === numeroActual ? validado : null
  const esRuc = tipo?.codigo.startsWith('RUC')

  async function validar() {
    const numero = String(form.getValues('numeroDocumento') ?? '').trim()
    if (!tipo || !numero) return
    try {
      const r = await consulta.mutateAsync({ tipo: tipo.codigo, numero })
      setValidado(r)
      if (r.nombres) form.setValue('nombres', r.nombres, { shouldValidate: true })
      if (r.apellidos) form.setValue('apellidos', r.apellidos, { shouldValidate: true })
      form.setValue('razonSocial', r.razonSocial ?? '', { shouldValidate: true })
      if (r.fuente === 'SUNAT' && r.estado !== 'ACTIVO') {
        toast.warning(
          `SUNAT: el RUC está ${r.estado?.toLowerCase()} y ${r.condicion?.toLowerCase()}`,
        )
      } else {
        toast.success(`Validado en ${r.fuente}`)
      }
    } catch (e) {
      setValidado(null)
      toast.error(mensajeDeError(e))
    }
  }

  const opciones = tipos ?? []

  // Siempre debe haber un tipo elegido: DNI, o el primero habilitado si DNI estuviera inhabilitado.
  useEffect(() => {
    if (!tipos?.length) return
    const actual = form.getValues('idTipoDocumento') as number | null
    const valido =
      actual != null && (tipos.some((t) => t.idTipoDocumento === actual) || actual === idTipoActual)
    if (!valido) {
      const porDefecto = tipos.find((t) => t.idTipoDocumento === ID_DNI) ?? tipos[0]!
      form.setValue('idTipoDocumento', porDefecto.idTipoDocumento)
    }
  }, [tipos, form, idTipoActual])
  const extra =
    idTipoActual && !opciones.some((t) => t.idTipoDocumento === idTipoActual) ? idTipoActual : null

  return (
    <div className="grid gap-3">
      <div className="grid gap-4 sm:grid-cols-[120px_1fr]">
        <Field
          label="Documento"
          htmlFor="tipo-doc"
          error={errors.idTipoDocumento?.message as string | undefined}
        >
          {/* Se espera a tener los tipos para que el valor guardado (o DNI) quede seleccionado. */}
          {tipos ? (
            <NativeSelect
              id="tipo-doc"
              {...form.register('idTipoDocumento', {
                setValueAs: (v) => (v === '' || v == null ? null : Number(v)),
                onChange: () => {
                  setValidado(null)
                  form.setValue('razonSocial', '')
                },
              })}
            >
              {opciones.map((t) => (
                <option key={t.idTipoDocumento} value={t.idTipoDocumento}>
                  {t.codigo}
                </option>
              ))}
              {extra && <option value={extra}>Tipo actual (inhabilitado)</option>}
            </NativeSelect>
          ) : (
            <NativeSelect id="tipo-doc" disabled>
              <option>Cargando…</option>
            </NativeSelect>
          )}
        </Field>
        <Field
          label="Número"
          htmlFor="numero-doc"
          error={errors.numeroDocumento?.message as string | undefined}
          hint={tipo ? `${tipo.nombre} · hasta ${tipo.longitudMaxima} caracteres` : undefined}
        >
          {/* Si no hay espacio, el botón de validar baja a otra línea y el número conserva su ancho. */}
          <div className="flex flex-wrap gap-2">
            <Input
              id="numero-doc"
              className="min-w-44 flex-1 text-base tracking-wide"
              inputMode={fuente ? 'numeric' : 'text'}
              maxLength={tipo?.longitudMaxima ?? 20}
              {...form.register('numeroDocumento', { onChange: () => setValidado(null) })}
            />
            {fuente && (
              <Button
                type="button"
                variant="outline"
                disabled={consulta.isPending}
                onClick={validar}
                className="flex-1 sm:flex-none"
              >
                {consulta.isPending ? 'Consultando…' : `Validar en ${fuente}`}
              </Button>
            )}
          </div>
        </Field>
      </div>

      {vigente && (
        <p className="flex items-center gap-2 text-sm text-success">
          <BadgeCheckIcon className="size-4" strokeWidth={1.5} />
          {vigente.fuente === 'RENIEC'
            ? `RENIEC: ${vigente.nombres} ${vigente.apellidos}`
            : `SUNAT: ${vigente.razonSocial} · ${vigente.estado} · ${vigente.condicion}`}
        </p>
      )}

      {esRuc && (
        <Field
          label="Razón social"
          htmlFor="razon-social"
          hint={
            tipo?.codigo === 'RUC20'
              ? 'Nombres y apellidos son de la persona de contacto.'
              : undefined
          }
          error={errors.razonSocial?.message as string | undefined}
        >
          <Input
            id="razon-social"
            placeholder="Se completa al validar en SUNAT"
            {...form.register('razonSocial')}
          />
        </Field>
      )}

      {USAR_MOCK && fuente && (
        <p className="text-xs text-white/40">
          Datos simulados para probar:{' '}
          {fuente === 'RENIEC'
            ? `DNI ${DOCUMENTOS_DEMO.dni.join(', ')}`
            : tipo?.codigo === 'RUC10'
              ? `RUC ${DOCUMENTOS_DEMO.ruc10.join(', ')}`
              : `RUC ${DOCUMENTOS_DEMO.ruc20.join(', ')}`}
        </p>
      )}
    </div>
  )
}
