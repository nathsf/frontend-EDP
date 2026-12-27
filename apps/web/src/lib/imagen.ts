const LADO_MAXIMO = 1280

/**
 * Reduce la imagen en el navegador antes de enviarla.
 * Con el API real se subirá el archivo a S3/R2 y se guardará su URL; el simulado guarda la data URL.
 */
async function reducirImagen(archivo: File): Promise<string> {
  const bitmap = await createImageBitmap(archivo)
  const escala = Math.min(1, LADO_MAXIMO / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * escala)
  canvas.height = Math.round(bitmap.height * escala)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.82)
}

/** Valida el archivo elegido y lo devuelve reducido; el error trae un mensaje para mostrar. */
export async function leerImagen(archivo: File): Promise<string> {
  if (!archivo.type.startsWith('image/'))
    throw new Error('Elige un archivo de imagen (JPG, PNG o WebP)')
  if (archivo.size > 8 * 1024 * 1024) throw new Error('La imagen pesa más de 8 MB')
  try {
    return await reducirImagen(archivo)
  } catch {
    throw new Error('No se pudo leer la imagen')
  }
}
