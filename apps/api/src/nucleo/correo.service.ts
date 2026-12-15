import { Injectable, Logger } from '@nestjs/common'

export interface Correo {
  para: string
  asunto: string
  texto: string
}

/**
 * Envío de correos. Por ahora los registra en el log; el siguiente paso es encolarlos
 * en BullMQ (Redis) y enviarlos con el proveedor SMTP de la escuela.
 */
@Injectable()
export class CorreoService {
  private readonly log = new Logger('Correo')
  readonly enviados: Correo[] = []

  async enviar(correo: Correo) {
    this.enviados.push(correo)
    if (this.enviados.length > 50) this.enviados.shift()
    this.log.log(`Para ${correo.para}: ${correo.asunto}`)
  }
}
