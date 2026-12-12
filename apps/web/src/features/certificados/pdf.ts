import type { Certificado } from '@escuela/shared'
import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, type PDFFont, type PDFPage, degrees, rgb } from 'pdf-lib'
import QRCode from 'qrcode'
import { formatoFecha } from '@/lib/fechas'

/*
 * Certificado en PDF, generado en el navegador con el diseño de la escuela en versión clara:
 * fondo blanco cálido, trazos de circuito turquesa, logo en negro, Montserrat y Open Sans.
 * Cuando exista el API, el mismo diseño se generará en el servidor (BullMQ) y se guardará en S3/R2;
 * este archivo sirve de referencia visual.
 */

const A4_HORIZONTAL: [number, number] = [841.89, 595.28]
const TURQUESA = rgb(0x2e / 255, 0xc5 / 255, 0xc7 / 255)
const TURQUESA_TEXTO = rgb(0x12 / 255, 0x8a / 255, 0x8c / 255) // más oscuro, legible sobre blanco
const TINTA = rgb(0.07, 0.07, 0.07)
const GRIS = rgb(0.36, 0.38, 0.4)
const FONDO = rgb(0.988, 0.988, 0.98)

async function bytes(url: string) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`No se pudo cargar ${url}`)
  return r.arrayBuffer()
}

function centrado(
  page: PDFPage,
  texto: string,
  y: number,
  font: PDFFont,
  size: number,
  color = TINTA,
) {
  const ancho = font.widthOfTextAtSize(texto, size)
  page.drawText(texto, { x: (page.getWidth() - ancho) / 2, y, size, font, color })
}

/** Reduce el tamaño hasta que el texto quepa en el ancho dado. */
function ajustar(texto: string, font: PDFFont, size: number, max: number) {
  let s = size
  while (s > 10 && font.widthOfTextAtSize(texto, s) > max) s -= 1
  return s
}

/** Trazos de circuito en una esquina: líneas en ángulo de 45° que terminan en un nodo. */
function circuito(page: PDFPage, x: number, y: number, sx: 1 | -1, sy: 1 | -1) {
  const trazos: [number, number][][] = [
    [
      [0, 40],
      [70, 40],
      [100, 70],
      [180, 70],
    ],
    [
      [0, 64],
      [50, 64],
      [80, 94],
      [120, 94],
    ],
    [
      [40, 0],
      [40, 26],
      [64, 50],
    ],
    [
      [66, 0],
      [66, 18],
      [96, 48],
      [140, 48],
    ],
    [
      [92, 0],
      [92, 12],
      [110, 30],
      [210, 30],
    ],
  ]
  for (const t of trazos) {
    for (let i = 0; i < t.length - 1; i++) {
      const [a, b] = [t[i]!, t[i + 1]!]
      page.drawLine({
        start: { x: x + sx * a[0], y: y + sy * a[1] },
        end: { x: x + sx * b[0], y: y + sy * b[1] },
        thickness: 0.9,
        color: TURQUESA,
        opacity: 0.75,
      })
    }
    const fin = t[t.length - 1]!
    page.drawCircle({
      x: x + sx * fin[0],
      y: y + sy * fin[1],
      size: 2.6,
      borderColor: TURQUESA,
      borderWidth: 0.9,
      color: FONDO,
    })
  }
}

export async function generarCertificadoPdf(c: Certificado): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  pdf.setTitle(`Certificado ${c.codigoValidacion}`)
  pdf.setAuthor('Escuela de Construcción Digital')
  pdf.setSubject(`${c.curso} · ${c.nombreEstudiante}`)

  const [titulo, subtitulo, texto, cursiva, logoPng] = await Promise.all([
    bytes('/fonts/Montserrat-Bold.ttf'),
    bytes('/fonts/Montserrat-SemiBold.ttf'),
    bytes('/fonts/OpenSans-Regular.ttf'),
    bytes('/fonts/OpenSans-Italic.ttf'),
    bytes('/logo-ecd-oscuro.png'),
  ])
  const fTitulo = await pdf.embedFont(titulo, { subset: true })
  const fSub = await pdf.embedFont(subtitulo, { subset: true })
  const fTexto = await pdf.embedFont(texto, { subset: true })
  const fCursiva = await pdf.embedFont(cursiva, { subset: true })
  const logo = await pdf.embedPng(logoPng)

  const urlValidacion = `${window.location.origin}/validar-certificado?codigo=${encodeURIComponent(c.codigoValidacion)}`
  const qr = await pdf.embedPng(
    await QRCode.toDataURL(urlValidacion, {
      margin: 0,
      width: 300,
      color: { dark: '#111111', light: '#00000000' },
    }),
  )

  const page = pdf.addPage(A4_HORIZONTAL)
  const { width: W, height: H } = page.getSize()

  // Fondo y marco fino (como los marcos del sitio, en versión clara).
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: FONDO })
  page.drawRectangle({
    x: 22,
    y: 22,
    width: W - 44,
    height: H - 44,
    borderColor: TINTA,
    borderWidth: 0.6,
    borderOpacity: 0.85,
  })
  // Circuitos en las esquinas superiores, para no cruzarse con la firma ni el QR.
  circuito(page, 22, H - 22, 1, -1)
  circuito(page, W - 22, H - 22, -1, -1)

  // Encabezado
  const anchoLogo = 190
  const altoLogo = (logo.height / logo.width) * anchoLogo
  page.drawImage(logo, {
    x: (W - anchoLogo) / 2,
    y: H - 62 - altoLogo,
    width: anchoLogo,
    height: altoLogo,
  })

  centrado(page, 'CERTIFICADO', H - 165, fTitulo, 40)
  const linea = 70
  page.drawLine({
    start: { x: (W - linea) / 2, y: H - 180 },
    end: { x: (W + linea) / 2, y: H - 180 },
    thickness: 2,
    color: TURQUESA,
  })
  centrado(
    page,
    'La Escuela de Construcción Digital otorga el presente certificado a:',
    H - 210,
    fTexto,
    12,
    GRIS,
  )

  const nombre = c.nombreEstudiante.toUpperCase()
  centrado(page, nombre, H - 252, fTitulo, ajustar(nombre, fTitulo, 28, W - 160))
  centrado(page, `${c.tipoDocumento} ${c.numeroDocumento}`, H - 274, fTexto, 11, GRIS)

  centrado(page, 'por haber aprobado satisfactoriamente el curso', H - 306, fTexto, 12, GRIS)
  const curso = c.curso
  centrado(page, curso, H - 336, fSub, ajustar(curso, fSub, 20, W - 160), TURQUESA_TEXTO)
  centrado(
    page,
    `con nota final de ${c.notaFinal.toFixed(1)} sobre 20, en modalidad virtual.`,
    H - 360,
    fTexto,
    12,
    GRIS,
  )

  // Pie: fecha y firma a la izquierda, QR y código a la derecha.
  const yPie = 92
  page.drawText(`Lima, ${formatoFecha(c.fechaEmision)}`, {
    x: 70,
    y: yPie + 48,
    size: 11,
    font: fTexto,
    color: GRIS,
  })
  page.drawLine({
    start: { x: 70, y: yPie + 18 },
    end: { x: 270, y: yPie + 18 },
    thickness: 0.6,
    color: TINTA,
  })
  page.drawText('Dirección Académica', { x: 70, y: yPie + 2, size: 11, font: fSub, color: TINTA })
  page.drawText('Escuela de Construcción Digital E.I.R.L.', {
    x: 70,
    y: yPie - 13,
    size: 9,
    font: fTexto,
    color: GRIS,
  })

  const lado = 78
  const xQr = W - 70 - lado
  page.drawImage(qr, { x: xQr, y: yPie - 16, width: lado, height: lado })
  const etiqueta = 'Código de validación'
  const codigo = c.codigoValidacion
  const xTexto = xQr - 16
  page.drawText(etiqueta, {
    x: xTexto - fTexto.widthOfTextAtSize(etiqueta, 9),
    y: yPie + 44,
    size: 9,
    font: fTexto,
    color: GRIS,
  })
  // Píldora con el código, como las etiquetas del sitio.
  const anchoCodigo = fTitulo.widthOfTextAtSize(codigo, 11)
  page.drawRectangle({
    x: xTexto - anchoCodigo - 20,
    y: yPie + 18,
    width: anchoCodigo + 20,
    height: 20,
    color: TINTA,
    borderColor: TINTA,
    borderWidth: 0,
  })
  page.drawText(codigo, {
    x: xTexto - anchoCodigo - 10,
    y: yPie + 24,
    size: 11,
    font: fTitulo,
    color: rgb(1, 1, 1),
  })
  const ayuda = 'Valídalo escaneando el QR o en la web de la escuela'
  page.drawText(ayuda, {
    x: xTexto - fCursiva.widthOfTextAtSize(ayuda, 8.5),
    y: yPie + 2,
    size: 8.5,
    font: fCursiva,
    color: GRIS,
  })

  if (c.estado === 'ANULADO') {
    const marca = 'ANULADO'
    const s = 110
    page.drawText(marca, {
      x: W / 2 - fTitulo.widthOfTextAtSize(marca, s) / 2 + 40,
      y: H / 2 - 120,
      size: s,
      font: fTitulo,
      color: rgb(0.8, 0.1, 0.1),
      opacity: 0.16,
      rotate: degrees(20),
    })
  }

  return pdf.save()
}

export async function descargarCertificadoPdf(c: Certificado) {
  const data = await generarCertificadoPdf(c)
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type: 'application/pdf' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `certificado-${c.codigoValidacion}.pdf`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
