import { Inject, Injectable, Logger } from '@nestjs/common'
import nodemailer, { type Transporter } from 'nodemailer'
import { ENTORNO, type Entorno } from '../config/entorno'

export interface Correo {
  para: string
  asunto: string
  texto: string
  html?: string
}

/**
 * Envío de correos por SMTP (Gmail, Outlook o el servidor de la escuela).
 * Sin SMTP_HOST no se envía nada: el correo queda en el log, útil en desarrollo.
 */
@Injectable()
export class CorreoService {
  private readonly log = new Logger('Correo')
  private readonly transporte: Transporter | null
  readonly enviados: Correo[] = []

  constructor(@Inject(ENTORNO) private readonly env: Entorno) {
    this.transporte = env.SMTP_HOST
      ? nodemailer.createTransport({
          host: env.SMTP_HOST,
          port: env.SMTP_PORT,
          secure: env.SMTP_SEGURO,
          auth: env.SMTP_USUARIO
            ? { user: env.SMTP_USUARIO, pass: env.SMTP_CLAVE ?? '' }
            : undefined,
          connectionTimeout: 10_000,
          greetingTimeout: 10_000,
          socketTimeout: 15_000,
        })
      : null
    this.log.log(
      this.transporte
        ? `Correos por SMTP (${env.SMTP_HOST}:${env.SMTP_PORT})`
        : 'Sin SMTP: los correos solo se registran en el log',
    )
  }

  /** true si los correos salen de verdad. */
  get activo() {
    return this.transporte !== null
  }

  /** Lanza si el servidor SMTP rechaza el envío. */
  async enviar(correo: Correo) {
    this.enviados.push(correo)
    if (this.enviados.length > 50) this.enviados.shift()
    if (!this.transporte) {
      this.log.log(`(sin enviar) Para ${correo.para}: ${correo.asunto}`)
      return
    }
    const remitente =
      this.env.CORREO_REMITENTE || `Escuela de Construcción Digital <${this.env.SMTP_USUARIO}>`
    await this.transporte.sendMail({
      from: remitente,
      to: correo.para,
      subject: correo.asunto,
      text: correo.texto,
      html: correo.html,
    })
    this.log.log(`Enviado a ${correo.para}: ${correo.asunto}`)
  }
}
