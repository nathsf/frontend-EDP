/**
 * Estados y catálogos tal como los guarda la base (ENUM de MySQL).
 * Fuente: modelo escuela_digital_v2_corregido.sql.
 */

export const ROLES = ['ADMIN', 'DOCENTE', 'ESTUDIANTE'] as const
export type Rol = (typeof ROLES)[number]

export const ESTADOS_USUARIO = ['ACTIVO', 'INACTIVO', 'BLOQUEADO'] as const
export type EstadoUsuario = (typeof ESTADOS_USUARIO)[number]

export const ESTADOS_CURSO = [
  'BORRADOR',
  'PUBLICADO',
  'EN_CURSO',
  'FINALIZADO',
  'CANCELADO',
] as const
export type EstadoCurso = (typeof ESTADOS_CURSO)[number]

export const NIVELES_CURSO = ['BASICO', 'INTERMEDIO', 'AVANZADO'] as const
export type NivelCurso = (typeof NIVELES_CURSO)[number]

/**
 * Todos los cursos son virtuales. La modalidad indica cómo se dictan:
 * SINCRONO (clases en vivo), ASINCRONO (a su ritmo, con grabaciones) o MIXTO (ambos).
 */
export const MODALIDADES_CURSO = ['SINCRONO', 'ASINCRONO', 'MIXTO'] as const
export type ModalidadCurso = (typeof MODALIDADES_CURSO)[number]

export const TIPOS_LECCION = ['VIDEO', 'DOCUMENTO', 'ENLACE', 'TEXTO'] as const
export type TipoLeccion = (typeof TIPOS_LECCION)[number]

export const ESTADOS_MATRICULA = ['ACTIVA', 'RETIRADA', 'SUSPENDIDA', 'FINALIZADA'] as const
export type EstadoMatricula = (typeof ESTADOS_MATRICULA)[number]

export const RESULTADOS_MATRICULA = ['PENDIENTE', 'APROBADO', 'DESAPROBADO'] as const
export type ResultadoMatricula = (typeof RESULTADOS_MATRICULA)[number]

export const PLATAFORMAS_SESION = ['ZOOM', 'MEET', 'TEAMS', 'JITSI'] as const
export type PlataformaSesion = (typeof PLATAFORMAS_SESION)[number]

export const ESTADOS_SESION = ['PROGRAMADA', 'EN_CURSO', 'FINALIZADA', 'CANCELADA'] as const
export type EstadoSesion = (typeof ESTADOS_SESION)[number]

export const ESTADOS_ASISTENCIA = ['PRESENTE', 'AUSENTE', 'TARDANZA', 'JUSTIFICADO'] as const
export type EstadoAsistencia = (typeof ESTADOS_ASISTENCIA)[number]

export const TIPOS_EVALUACION = ['EXAMEN', 'PRACTICA', 'CUESTIONARIO', 'TAREA'] as const
export type TipoEvaluacion = (typeof TIPOS_EVALUACION)[number]

export const ESTADOS_EVALUACION = ['BORRADOR', 'PUBLICADA', 'CERRADA'] as const
export type EstadoEvaluacion = (typeof ESTADOS_EVALUACION)[number]

export const TIPOS_PREGUNTA = ['OPCION_UNICA', 'OPCION_MULTIPLE', 'ABIERTA'] as const
export type TipoPregunta = (typeof TIPOS_PREGUNTA)[number]

export const ESTADOS_INTENTO = ['EN_CURSO', 'ENTREGADO', 'CALIFICADO', 'ANULADO'] as const
export type EstadoIntento = (typeof ESTADOS_INTENTO)[number]

export const ESTADOS_CERTIFICADO = ['EMITIDO', 'ANULADO'] as const
export type EstadoCertificado = (typeof ESTADOS_CERTIFICADO)[number]

/** Lo que se cobra: un programa completo o un curso suelto. */
export const CONCEPTOS_PAGO = ['PROGRAMA', 'CURSO'] as const

/** Cada cuánto vence una cuota: cada 15 días o cada mes. */
export const FRECUENCIAS_PAGO = ['QUINCENAL', 'MENSUAL'] as const
export type FrecuenciaPago = (typeof FRECUENCIAS_PAGO)[number]

export const MEDIOS_PAGO = [
  'YAPE',
  'PLIN',
  'TRANSFERENCIA',
  'DEPOSITO',
  'TARJETA',
  'EFECTIVO',
] as const
export type MedioPago = (typeof MEDIOS_PAGO)[number]

export const ESTADOS_PAGO = ['POR_VERIFICAR', 'VERIFICADO', 'RECHAZADO'] as const
export type EstadoPago = (typeof ESTADOS_PAGO)[number]

export const ESTADOS_CRONOGRAMA = ['VIGENTE', 'ANULADO'] as const
export type EstadoCronograma = (typeof ESTADOS_CRONOGRAMA)[number]

/** No se guarda en la base: se calcula con los pagos y la fecha de vencimiento. */
export const ESTADOS_CUOTA = ['PENDIENTE', 'EN_REVISION', 'PAGADA', 'VENCIDA'] as const
export type EstadoCuota = (typeof ESTADOS_CUOTA)[number]

/** Resumen calculado de todo el cronograma. */
export const SITUACIONES_CRONOGRAMA = ['AL_DIA', 'ATRASADO', 'COMPLETO', 'ANULADO'] as const
export type SituacionCronograma = (typeof SITUACIONES_CRONOGRAMA)[number]

/** Transiciones de curso que el backend permite (sección 6.3 del análisis). */
export const TRANSICIONES_CURSO: Record<EstadoCurso, readonly EstadoCurso[]> = {
  BORRADOR: ['PUBLICADO', 'CANCELADO'],
  PUBLICADO: ['EN_CURSO', 'CANCELADO'],
  EN_CURSO: ['FINALIZADO', 'CANCELADO'],
  FINALIZADO: [],
  CANCELADO: [],
}

/** Transiciones de matrícula (el resultado lo calcula la base al FINALIZAR). */
export const TRANSICIONES_MATRICULA: Record<EstadoMatricula, readonly EstadoMatricula[]> = {
  ACTIVA: ['RETIRADA', 'SUSPENDIDA', 'FINALIZADA'],
  RETIRADA: ['ACTIVA'],
  SUSPENDIDA: ['ACTIVA'],
  FINALIZADA: ['FINALIZADA'],
}

export function puedeTransicionar<E extends string>(
  mapa: Record<E, readonly E[]>,
  desde: E,
  hacia: E,
): boolean {
  return mapa[desde].includes(hacia)
}

/** Etiquetas legibles para la interfaz. */
export const ETIQUETAS: Record<string, string> = {
  ADMIN: 'Administrador',
  DOCENTE: 'Docente',
  ESTUDIANTE: 'Estudiante',
  BORRADOR: 'Borrador',
  PUBLICADO: 'Publicado',
  PUBLICADA: 'Publicada',
  EN_CURSO: 'En curso',
  FINALIZADO: 'Finalizado',
  FINALIZADA: 'Finalizada',
  CANCELADO: 'Cancelado',
  CANCELADA: 'Cancelada',
  CERRADA: 'Cerrada',
  BASICO: 'Básico',
  INTERMEDIO: 'Intermedio',
  AVANZADO: 'Avanzado',
  SINCRONO: 'Síncrono',
  ASINCRONO: 'Asíncrono',
  MIXTO: 'Síncrono y asíncrono',
  ACTIVO: 'Activo',
  INACTIVO: 'Inactivo',
  BLOQUEADO: 'Bloqueado',
  ACTIVA: 'Activa',
  RETIRADA: 'Retirada',
  SUSPENDIDA: 'Suspendida',
  PENDIENTE: 'Pendiente',
  APROBADO: 'Aprobado',
  DESAPROBADO: 'Desaprobado',
  PROGRAMADA: 'Programada',
  PRESENTE: 'Presente',
  AUSENTE: 'Ausente',
  TARDANZA: 'Tardanza',
  JUSTIFICADO: 'Justificado',
  EXAMEN: 'Examen',
  PRACTICA: 'Práctica',
  CUESTIONARIO: 'Cuestionario',
  TAREA: 'Tarea',
  OPCION_UNICA: 'Opción única',
  OPCION_MULTIPLE: 'Opción múltiple',
  ABIERTA: 'Abierta',
  ENTREGADO: 'Entregado',
  CALIFICADO: 'Calificado',
  ANULADO: 'Anulado',
  EMITIDO: 'Emitido',
  VIDEO: 'Video',
  DOCUMENTO: 'Documento',
  ENLACE: 'Enlace',
  TEXTO: 'Texto',
  ZOOM: 'Zoom',
  MEET: 'Google Meet',
  TEAMS: 'Microsoft Teams',
  JITSI: 'Jitsi Meet',
  PROGRAMA: 'Programa',
  CURSO: 'Curso',
  QUINCENAL: 'Cada 15 días',
  MENSUAL: 'Cada mes',
  YAPE: 'Yape',
  PLIN: 'Plin',
  TRANSFERENCIA: 'Transferencia',
  DEPOSITO: 'Depósito',
  TARJETA: 'Tarjeta',
  EFECTIVO: 'Efectivo',
  POR_VERIFICAR: 'Por verificar',
  VERIFICADO: 'Verificado',
  RECHAZADO: 'Rechazado',
  VIGENTE: 'Vigente',
  EN_REVISION: 'En revisión',
  PAGADA: 'Pagada',
  VENCIDA: 'Vencida',
  AL_DIA: 'Al día',
  ATRASADO: 'Atrasado',
  COMPLETO: 'Pagado por completo',
  DESHABILITADOS: 'Cursos deshabilitados',
}

/** "Examen enviado", "Tarea enviada"…: concuerda con el género del tipo de evaluación. */
export function etiquetaEnviada(tipo: TipoEvaluacion): string {
  const femenino = tipo === 'PRACTICA' || tipo === 'TAREA'
  return `${etiqueta(tipo)} ${femenino ? 'enviada' : 'enviado'}`
}

export function etiqueta(valor: string): string {
  return ETIQUETAS[valor] ?? valor
}
