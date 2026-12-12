import { type Leccion, type Material, etiqueta } from '@escuela/shared'
import { ExternalLinkIcon, FileTextIcon, PaperclipIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'

/** Muestra una lección según su tipo (VIDEO, DOCUMENTO, ENLACE, TEXTO). */
export function VisorLeccion({
  leccion,
  materiales,
}: {
  leccion: Leccion
  materiales: Material[]
}) {
  return (
    <div>
      {leccion.tipo === 'VIDEO' && leccion.urlContenido && (
        <div className="aspect-video overflow-hidden rounded-xl border border-white/12 bg-black">
          {/\.(mp4|webm|m3u8)(\?|$)/i.test(leccion.urlContenido) ? (
            // Sin botón de descarga ni menú contextual. La protección real la da el API con
            // URLs firmadas de corta duración (o streaming HLS), no el navegador.
            <video
              src={leccion.urlContenido}
              controls
              controlsList="nodownload noremoteplayback"
              disablePictureInPicture
              onContextMenu={(e) => e.preventDefault()}
              preload="metadata"
              className="size-full"
              title={leccion.titulo}
            />
          ) : (
            // Embeds de Bunny Stream, Mux, Cloudflare Stream, YouTube o Vimeo.
            <iframe
              src={leccion.urlContenido}
              title={leccion.titulo}
              className="size-full"
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
            />
          )}
        </div>
      )}
      {leccion.tipo === 'DOCUMENTO' && (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-white/12 bg-black/40 px-6 py-12 text-center">
          <FileTextIcon className="size-9 text-primary" />
          <p className="text-sm text-white/70">
            El documento se abre con un enlace temporal y seguro.
          </p>
          <Button asChild>
            <a href={leccion.urlContenido ?? '#'} target="_blank" rel="noreferrer">
              Abrir documento <ExternalLinkIcon />
            </a>
          </Button>
        </div>
      )}
      {leccion.tipo === 'ENLACE' && (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-white/12 bg-black/40 px-6 py-12 text-center">
          <p className="text-sm text-white/70">Esta lección es un recurso externo.</p>
          <Button asChild>
            <a href={leccion.urlContenido ?? '#'} target="_blank" rel="noreferrer">
              Abrir enlace <ExternalLinkIcon />
            </a>
          </Button>
        </div>
      )}
      {leccion.tipo === 'TEXTO' && (
        <div className="rounded-xl border border-white/12 bg-black/40 p-6 leading-relaxed whitespace-pre-line text-white/85">
          {leccion.contenido}
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/55">
        <span>{etiqueta(leccion.tipo)}</span>
        {leccion.duracionMinutos && <span>· {leccion.duracionMinutos} min</span>}
      </div>
      <h2 className="mt-1 text-xl font-bold">{leccion.titulo}</h2>

      {materiales.length > 0 && (
        <div className="mt-6">
          <h3 className="text-sm font-semibold text-white/80">Materiales de la lección</h3>
          <ul className="mt-2 space-y-1.5">
            {materiales.map((m) => (
              <li key={m.idMaterial}>
                <a
                  href={m.url}
                  className="inline-flex items-center gap-2 text-sm text-primary hover:underline"
                >
                  <PaperclipIcon className="size-4" /> {m.titulo}
                  {m.tipoArchivo && <span className="text-xs text-white/40">{m.tipoArchivo}</span>}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
