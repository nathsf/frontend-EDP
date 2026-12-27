import { type AnuncioFormInput, anuncioFormSchema } from '@escuela/shared'
import { zodResolver } from '@hookform/resolvers/zod'
import { ImageIcon, XIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Field } from '@/components/ui/misc'
import { mensajeDeError } from '@/lib/api-client'
import { localLimaAIso } from '@/lib/fechas'
import { leerImagen } from '@/lib/imagen'
import { useCrearAnuncio } from '../api'
import { ListaAnuncios } from './lista-anuncios'

/** Formulario de anuncio (con imagen opcional) y lista del curso. Lo usan docentes y administradores. */
export function PanelAnuncios({ idCurso }: { idCurso: number }) {
  const crear = useCrearAnuncio(idCurso)
  const archivoRef = useRef<HTMLInputElement>(null)
  const [imagen, setImagen] = useState<string | null>(null)
  const form = useForm<AnuncioFormInput>({
    resolver: zodResolver(anuncioFormSchema),
    defaultValues: { titulo: '', contenido: '' },
  })
  const { errors } = form.formState

  async function elegirImagen(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    try {
      setImagen(await leerImagen(archivo))
    } catch (err) {
      toast.error(mensajeDeError(err))
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      <form
        className="h-fit rounded-xl border border-white/12 bg-card p-5"
        noValidate
        onSubmit={form.handleSubmit((d) =>
          crear.mutate(
            {
              ...d,
              imagenUrl: imagen ?? undefined,
              fechaExpiracion: d.fechaExpiracion ? localLimaAIso(d.fechaExpiracion) : undefined,
            },
            {
              onSuccess: () => {
                toast.success('Anuncio publicado. Se notificará a los matriculados.')
                form.reset()
                setImagen(null)
              },
              onError: (e) => toast.error(mensajeDeError(e)),
            },
          ),
        )}
      >
        <h3 className="font-bold">Nuevo anuncio</h3>
        <div className="mt-4 grid gap-4">
          <Field label="Título" htmlFor="a-titulo" error={errors.titulo?.message}>
            <Input id="a-titulo" {...form.register('titulo')} />
          </Field>
          <Field label="Mensaje" htmlFor="a-contenido" error={errors.contenido?.message}>
            <Textarea id="a-contenido" rows={5} {...form.register('contenido')} />
          </Field>
          <div className="grid gap-2">
            <span className="text-sm font-medium">Imagen (opcional)</span>
            {imagen ? (
              <div className="relative overflow-hidden rounded-lg border border-white/15">
                <img src={imagen} alt="Vista previa" className="max-h-48 w-full object-cover" />
                <button
                  type="button"
                  aria-label="Quitar imagen"
                  onClick={() => setImagen(null)}
                  className="absolute top-2 right-2 rounded-full bg-black/70 p-1.5 hover:bg-black"
                >
                  <XIcon className="size-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => archivoRef.current?.click()}
                className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-white/25 py-5 text-sm text-white/60 hover:border-primary hover:text-primary"
              >
                <ImageIcon className="size-5" strokeWidth={1.25} /> Elegir imagen
              </button>
            )}
            <input
              ref={archivoRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={elegirImagen}
            />
          </div>
          <Field label="Visible hasta (opcional)" htmlFor="a-exp">
            <Input id="a-exp" type="datetime-local" {...form.register('fechaExpiracion')} />
          </Field>
          <Button type="submit" variant="solid" disabled={crear.isPending}>
            Publicar anuncio
          </Button>
        </div>
      </form>
      <ListaAnuncios idCurso={idCurso} />
    </div>
  )
}
