/**
 * Reglas de documentos peruanos que el frontend puede revisar antes de
 * consultar RENIEC o SUNAT.
 */

export function esDniValido(dni: string): boolean {
  return /^\d{8}$/.test(dni)
}

/**
 * RUC: 11 dígitos, empieza con 10 (persona natural), 15, 17 o 20 (persona jurídica)
 * y el último dígito es el verificador (módulo 11 con pesos 5,4,3,2,7,6,5,4,3,2).
 */
export function esRucValido(ruc: string): boolean {
  if (!/^(10|15|17|20)\d{9}$/.test(ruc)) return false
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]
  const suma = pesos.reduce((s, p, i) => s + p * Number(ruc[i]), 0)
  const resto = 11 - (suma % 11)
  const verificador = resto === 10 ? 0 : resto === 11 ? 1 : resto
  return verificador === Number(ruc[10])
}

/** Tipo de RUC según el prefijo: RUC10 persona natural, RUC20 empresa. */
export function tipoRuc(ruc: string): 'RUC10' | 'RUC20' | null {
  if (ruc.startsWith('10')) return 'RUC10'
  if (ruc.startsWith('20')) return 'RUC20'
  return null
}
