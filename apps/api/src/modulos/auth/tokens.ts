import { createHash, randomBytes } from 'node:crypto'

export const tokenAleatorio = () => randomBytes(32).toString('base64url')
export const sha256 = (texto: string) => createHash('sha256').update(texto).digest('hex')
export const COOKIE_REFRESCO = 'edp_refresco'
