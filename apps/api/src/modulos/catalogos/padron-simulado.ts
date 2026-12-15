// Copia de apps/web/src/mocks/padrones.ts: el API usa el mismo padrón de prueba (PROVEEDOR_IDENTIDAD=simulado).
/**
 * Padrones simulados de RENIEC (DNI) y SUNAT (RUC). Son datos ficticios para
 * desarrollar el flujo; el backend real consultará los servicios oficiales
 * (o un proveedor autorizado) desde el API, nunca desde el navegador.
 */
import type { ConsultaDocumento } from '@escuela/shared'

const RENIEC: Record<string, { nombres: string; apellidos: string }> = {
  '41234567': { nombres: 'Rosa', apellidos: 'Mendoza Huamán' },
  '42345678': { nombres: 'Carlos', apellidos: 'Rojas Paredes' },
  '43456789': { nombres: 'Lucía', apellidos: 'Torres Vílchez' },
  '71234567': { nombres: 'Ana', apellidos: 'Quispe Mamani' },
  '72345678': { nombres: 'Jorge', apellidos: 'Huanca Ccori' },
  '46789012': { nombres: 'Miguel Ángel', apellidos: 'Poma Ccanto' },
  '45678901': { nombres: 'Karina', apellidos: 'Salazar Rivera' },
  '47890123': { nombres: 'Luis Alberto', apellidos: 'Cárdenas Ríos' },
  '70011223': { nombres: 'Sofía', apellidos: 'Ñahui Condori' },
}

const SUNAT: Record<string, { razonSocial: string; estado: string; condicion: string }> = {
  // RUC10: persona natural con negocio (prefijo 10 + DNI + verificador)
  '10712345671': { razonSocial: 'QUISPE MAMANI ANA', estado: 'ACTIVO', condicion: 'HABIDO' },
  '10723456784': { razonSocial: 'HUANCA CCORI JORGE', estado: 'ACTIVO', condicion: 'HABIDO' },
  '10467890129': { razonSocial: 'POMA CCANTO MIGUEL ANGEL', estado: 'ACTIVO', condicion: 'HABIDO' },
  // RUC20: empresas
  '20601234565': {
    razonSocial: 'CONSTRUCTORA ANDINA DEL CENTRO S.A.C.',
    estado: 'ACTIVO',
    condicion: 'HABIDO',
  },
  '20487654320': {
    razonSocial: 'INGENIERÍA Y PROYECTOS MANTARO E.I.R.L.',
    estado: 'ACTIVO',
    condicion: 'HABIDO',
  },
  '20512345671': {
    razonSocial: 'INMOBILIARIA WANKA S.A.',
    estado: 'BAJA DE OFICIO',
    condicion: 'NO HABIDO',
  },
}

/** Documentos de ejemplo para probar la consulta en el API simulado. */
export const DOCUMENTOS_DEMO = {
  dni: ['46789012', '45678901', '47890123', '70011223'],
  ruc10: ['10467890129'],
  ruc20: ['20601234565', '20487654320'],
}

export function consultarReniec(dni: string): ConsultaDocumento | null {
  const p = RENIEC[dni]
  if (!p) return null
  return {
    fuente: 'RENIEC',
    numero: dni,
    nombres: p.nombres,
    apellidos: p.apellidos,
    razonSocial: null,
    estado: null,
    condicion: null,
  }
}

export function consultarSunat(ruc: string): ConsultaDocumento | null {
  const e = SUNAT[ruc]
  if (!e) return null
  // Para un RUC10, el titular es la persona del DNI contenido en el RUC.
  const persona = ruc.startsWith('10') ? RENIEC[ruc.slice(2, 10)] : undefined
  return {
    fuente: 'SUNAT',
    numero: ruc,
    nombres: persona?.nombres ?? null,
    apellidos: persona?.apellidos ?? null,
    razonSocial: e.razonSocial,
    estado: e.estado,
    condicion: e.condicion,
  }
}
