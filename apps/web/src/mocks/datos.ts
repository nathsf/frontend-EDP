/**
 * Base de datos simulada en memoria (solo desarrollo, VITE_API_MOCK=true).
 * Imita las tablas de escuela_digital_v2_corregido.sql con datos de ejemplo.
 */
import {
  hoyEnLima,
  planificarCuotas,
  type EstadoCronograma,
  type EstadoPago,
  type MedioPago,
  type PlanPagoFormInput,
} from '@escuela/shared'
import type {
  EstadoAsistencia,
  EstadoCertificado,
  EstadoCurso,
  EstadoEvaluacion,
  EstadoIntento,
  EstadoMatricula,
  EstadoSesion,
  EstadoUsuario,
  ModalidadCurso,
  NivelCurso,
  PlataformaSesion,
  ResultadoMatricula,
  Rol,
  TipoEvaluacion,
  TipoLeccion,
  TipoPregunta,
} from '@escuela/shared'

export interface UsuarioDb {
  idUsuario: number
  nombres: string
  apellidos: string
  correo: string
  password: string
  telefono: string | null
  idTipoDocumento: number | null
  numeroDocumento: string | null
  estado: EstadoUsuario
  razonSocial: string | null
  fotoUrl: string | null
  roles: Rol[]
  ultimoAcceso: string | null
}
export interface CursoDb {
  idCurso: number
  codigo: string
  nombre: string
  descripcion: string | null
  nivel: NivelCurso
  modalidad: ModalidadCurso
  duracionHoras: number
  capacidadMaxima: number
  notaAprobatoria: number
  fechaInicio: string
  fechaFin: string
  estado: EstadoCurso
  imagenUrl: string | null
  idPrograma: number | null
  prerrequisitos: number[]
  docentes: { idDocente: number; esResponsable: boolean }[]
}
export interface LeccionDb {
  idLeccion: number
  idModulo: number
  idCurso: number
  titulo: string
  tipo: TipoLeccion
  contenido: string | null
  urlContenido: string | null
  duracionMinutos: number | null
  orden: number
}
export interface PreguntaDb {
  idPregunta: number
  enunciado: string
  tipo: TipoPregunta
  puntaje: number
  orden: number
  alternativas: { idAlternativa: number; texto: string; esCorrecta: boolean; orden: number }[]
}
export interface EvaluacionDb {
  idEvaluacion: number
  idCurso: number
  titulo: string
  descripcion: string | null
  tipo: TipoEvaluacion
  fechaInicio: string
  fechaFin: string
  duracionMinutos: number | null
  puntajeMaximo: number
  notaMinima: number
  intentosPermitidos: number
  estado: EstadoEvaluacion
  preguntas: PreguntaDb[]
}
export interface RespuestaDb {
  idRespuesta: number
  idPregunta: number
  idsAlternativas: number[]
  textoRespuesta: string | null
  puntaje: number | null
  observacion: string | null
}
export interface IntentoDb {
  idIntento: number
  idEvaluacion: number
  idMatricula: number
  numeroIntento: number
  fechaInicio: string
  fechaEntrega: string | null
  puntajeObtenido: number | null
  estado: EstadoIntento
  respuestas: RespuestaDb[]
}

export interface Db {
  secuencia: number
  tiposDocumento: {
    idTipoDocumento: number
    codigo: string
    nombre: string
    longitudMaxima: number
    activo: boolean
  }[]
  programas: { idPrograma: number; nombre: string; descripcion: string | null; orden: number }[]
  codigosVerificacion: {
    idUsuario: number
    codigo: string
    accion: string
    expira: string
    usado: boolean
  }[]
  usuarios: UsuarioDb[]
  docentes: { idDocente: number; idUsuario: number; especialidad: string | null }[]
  estudiantes: { idEstudiante: number; idUsuario: number }[]
  cursos: CursoDb[]
  modulos: {
    idModulo: number
    idCurso: number
    titulo: string
    descripcion: string | null
    orden: number
  }[]
  lecciones: LeccionDb[]
  materiales: {
    idMaterial: number
    idCurso: number
    idLeccion: number | null
    idSesion: number | null
    titulo: string
    url: string
    tipoArchivo: string | null
  }[]
  matriculas: {
    idMatricula: number
    idCurso: number
    idEstudiante: number
    fechaMatricula: string
    estado: EstadoMatricula
    notaFinal: number | null
    resultado: ResultadoMatricula
    fechaFinalizacion: string | null
  }[]
  progreso: {
    idMatricula: number
    idLeccion: number
    completada: boolean
    fechaCompletado: string | null
  }[]
  sesiones: {
    idSesion: number
    idCurso: number
    idDocente: number
    titulo: string
    plataforma: PlataformaSesion
    enlace: string
    fechaInicio: string
    fechaFin: string
    estado: EstadoSesion
    urlGrabacion: string | null
    grabacionVisible: boolean
  }[]
  asistencias: { idSesion: number; idMatricula: number; estado: EstadoAsistencia }[]
  evaluaciones: EvaluacionDb[]
  intentos: IntentoDb[]
  certificados: {
    idCertificado: number
    idMatricula: number
    codigoValidacion: string
    nombreEstudiante: string
    tipoDocumento: string
    numeroDocumento: string
    fechaEmision: string
    estado: EstadoCertificado
  }[]
  anuncios: {
    idAnuncio: number
    idCurso: number
    idUsuario: number
    titulo: string
    contenido: string
    fechaPublicacion: string
    fechaExpiracion: string | null
    imagenUrl: string | null
  }[]
  planesPago: (PlanPagoFormInput & { idPrograma: number | null; idCurso: number | null })[]
  cronogramas: {
    idCronograma: number
    /** Uno de los dos: se cobra un programa o un curso. */
    idPrograma: number | null
    idCurso: number | null
    idEstudiante: number
    estado: EstadoCronograma
    cursosDeshabilitados: boolean
    fechaCreacion: string
  }[]
  cuotas: {
    idCuota: number
    idCronograma: number
    numero: number
    monto: number
    fechaVencimiento: string
  }[]
  pagos: {
    idPago: number
    idCuota: number
    monto: number
    medio: MedioPago
    numeroOperacion: string | null
    fechaPago: string
    comprobanteUrl: string | null
    estado: EstadoPago
    observacion: string | null
    registradoPor: number
    fechaRegistro: string
    revisadoPor: number | null
    fechaRevision: string | null
  }[]
}

const DIA = 86_400_000
const ahora = () => Date.now()
const enDias = (d: number, hora = 0) => new Date(ahora() + d * DIA + hora * 3_600_000).toISOString()
const soloFecha = (d: number) => enDias(d).slice(0, 10)

/** Contraseña de todas las cuentas de ejemplo. */
export const PASSWORD_DEMO = 'Escuela2026'

export function crearDbInicial(): Db {
  const db: Db = {
    secuencia: 1000,
    tiposDocumento: [
      {
        idTipoDocumento: 1,
        codigo: 'DNI',
        nombre: 'Documento Nacional de Identidad',
        longitudMaxima: 8,
        activo: true,
      },
      {
        idTipoDocumento: 2,
        codigo: 'CE',
        nombre: 'Carné de extranjería',
        longitudMaxima: 12,
        activo: true,
      },
      { idTipoDocumento: 3, codigo: 'PAS', nombre: 'Pasaporte', longitudMaxima: 12, activo: true },
      {
        idTipoDocumento: 4,
        codigo: 'PTP',
        nombre: 'Permiso Temporal de Permanencia',
        longitudMaxima: 15,
        activo: false,
      },
      {
        idTipoDocumento: 5,
        codigo: 'RUC10',
        nombre: 'RUC de persona natural',
        longitudMaxima: 11,
        activo: true,
      },
      {
        idTipoDocumento: 6,
        codigo: 'RUC20',
        nombre: 'RUC de persona jurídica',
        longitudMaxima: 11,
        activo: true,
      },
    ],
    programas: [
      {
        idPrograma: 1,
        nombre: 'Especialización BIM',
        descripcion: 'Ruta de modelado y coordinación BIM: se lleva en orden, de BIM 1 a BIM 2.',
        orden: 1,
      },
      {
        idPrograma: 2,
        nombre: 'Costos y planificación de obras',
        descripcion: 'Metrados, presupuestos y cronogramas de obra.',
        orden: 2,
      },
      {
        idPrograma: 3,
        nombre: 'Dibujo técnico',
        descripcion: 'Bases del dibujo asistido por computadora.',
        orden: 3,
      },
    ],
    codigosVerificacion: [],
    usuarios: [
      u(1, 'Rosa', 'Mendoza Huamán', 'admin@escueladigital.pe', ['ADMIN'], 1, '41234567'),
      u(2, 'Carlos', 'Rojas Paredes', 'docente@escueladigital.pe', ['DOCENTE'], 1, '42345678'),
      u(3, 'Lucía', 'Torres Vílchez', 'lucia.torres@escueladigital.pe', ['DOCENTE'], 1, '43456789'),
      u(4, 'Ana', 'Quispe Mamani', 'estudiante@escueladigital.pe', ['ESTUDIANTE'], 1, '71234567'),
      u(5, 'Jorge', 'Huanca Ccori', 'jorge.huanca@correo.pe', ['ESTUDIANTE'], 1, '72345678'),
      u(6, 'María', 'Salazar Ríos', 'maria.salazar@correo.pe', ['ESTUDIANTE'], null, null),
      u(7, 'Diego', 'Fernández Poma', 'diego.fernandez@correo.pe', ['ESTUDIANTE'], 2, '001234567'),
    ],
    docentes: [
      { idDocente: 1, idUsuario: 2, especialidad: 'Modelado BIM y Revit' },
      { idDocente: 2, idUsuario: 3, especialidad: 'Costos, metrados y planificación' },
    ],
    estudiantes: [
      { idEstudiante: 1, idUsuario: 4 },
      { idEstudiante: 2, idUsuario: 5 },
      { idEstudiante: 3, idUsuario: 6 },
      { idEstudiante: 4, idUsuario: 7 },
    ],
    cursos: [
      {
        idCurso: 1,
        codigo: 'BIM-1',
        idPrograma: 1,
        nombre: 'BIM 1: Modelado arquitectónico con Revit',
        descripcion:
          'Aprende a modelar un proyecto arquitectónico completo en Revit: muros, pisos, techos, escaleras, vistas, tablas y láminas listas para imprimir.',
        nivel: 'BASICO',
        modalidad: 'MIXTO',
        duracionHoras: 40,
        capacidadMaxima: 30,
        notaAprobatoria: 11,
        fechaInicio: soloFecha(-60),
        fechaFin: soloFecha(-5),
        estado: 'FINALIZADO',
        imagenUrl: null,
        prerrequisitos: [],
        docentes: [{ idDocente: 1, esResponsable: true }],
      },
      {
        idCurso: 2,
        codigo: 'BIM-2',
        idPrograma: 1,
        nombre: 'BIM 2: Coordinación y modelado estructural',
        descripcion:
          'Modelado estructural, familias paramétricas y coordinación entre especialidades con detección de interferencias.',
        nivel: 'INTERMEDIO',
        modalidad: 'SINCRONO',
        duracionHoras: 48,
        capacidadMaxima: 25,
        notaAprobatoria: 12,
        fechaInicio: soloFecha(-10),
        fechaFin: soloFecha(45),
        estado: 'EN_CURSO',
        imagenUrl: null,
        prerrequisitos: [1],
        docentes: [
          { idDocente: 1, esResponsable: true },
          { idDocente: 2, esResponsable: false },
        ],
      },
      {
        idCurso: 3,
        codigo: 'ACAD-2D',
        idPrograma: 3,
        nombre: 'AutoCAD 2D para construcción',
        descripcion:
          'Dibujo técnico de planos de arquitectura e ingeniería con AutoCAD, desde cero hasta la impresión a escala.',
        nivel: 'BASICO',
        modalidad: 'ASINCRONO',
        duracionHoras: 32,
        capacidadMaxima: 3,
        notaAprobatoria: 11,
        fechaInicio: soloFecha(14),
        fechaFin: soloFecha(60),
        estado: 'PUBLICADO',
        imagenUrl: null,
        prerrequisitos: [],
        docentes: [{ idDocente: 1, esResponsable: true }],
      },
      {
        idCurso: 4,
        codigo: 'S10-PRES',
        idPrograma: 2,
        nombre: 'Metrados y presupuestos con S10',
        descripcion:
          'Elabora metrados, análisis de precios unitarios y presupuestos de obra con S10 2005.',
        nivel: 'INTERMEDIO',
        modalidad: 'MIXTO',
        duracionHoras: 36,
        capacidadMaxima: 35,
        notaAprobatoria: 13,
        fechaInicio: soloFecha(7),
        fechaFin: soloFecha(50),
        estado: 'PUBLICADO',
        imagenUrl: null,
        prerrequisitos: [],
        docentes: [{ idDocente: 2, esResponsable: true }],
      },
      {
        idCurso: 5,
        codigo: 'MSP-OBRA',
        idPrograma: 2,
        nombre: 'Planificación de obras con MS Project',
        descripcion: 'Cronogramas, ruta crítica, recursos y seguimiento de obra.',
        nivel: 'AVANZADO',
        modalidad: 'SINCRONO',
        duracionHoras: 24,
        capacidadMaxima: 30,
        notaAprobatoria: 12,
        fechaInicio: soloFecha(30),
        fechaFin: soloFecha(70),
        estado: 'BORRADOR',
        imagenUrl: null,
        prerrequisitos: [4],
        docentes: [],
      },
    ],
    modulos: [],
    lecciones: [],
    materiales: [],
    matriculas: [
      mat(1, 1, 1, -58, 'FINALIZADA', 16, 'APROBADO', -5),
      mat(2, 1, 2, -58, 'FINALIZADA', 9, 'DESAPROBADO', -5),
      mat(3, 1, 4, -57, 'FINALIZADA', 14, 'APROBADO', -5),
      mat(4, 2, 1, -12, 'ACTIVA'),
      mat(5, 2, 4, -11, 'ACTIVA'),
      mat(6, 3, 3, -3, 'ACTIVA'),
      mat(7, 3, 2, -2, 'ACTIVA'),
    ],
    progreso: [],
    sesiones: [],
    asistencias: [],
    evaluaciones: [],
    intentos: [],
    certificados: [
      {
        idCertificado: 1,
        idMatricula: 1,
        codigoValidacion: 'EDP-BIM1-7Q4K2M',
        nombreEstudiante: 'Ana Quispe Mamani',
        tipoDocumento: 'DNI',
        numeroDocumento: '71234567',
        fechaEmision: enDias(-4),
        estado: 'EMITIDO',
      },
      {
        idCertificado: 2,
        idMatricula: 3,
        codigoValidacion: 'EDP-BIM1-3X9PLA',
        nombreEstudiante: 'Diego Fernández Poma',
        tipoDocumento: 'CE',
        numeroDocumento: '001234567',
        fechaEmision: enDias(-4),
        estado: 'EMITIDO',
      },
    ],
    planesPago: [
      {
        idPrograma: 1,
        idCurso: null,
        montoMatricula: 100,
        precio: 1200,
        numeroCuotas: 4,
        frecuencia: 'MENSUAL',
      },
      {
        idPrograma: 2,
        idCurso: null,
        montoMatricula: 80,
        precio: 600,
        numeroCuotas: 3,
        frecuencia: 'MENSUAL',
      },
      {
        idPrograma: null,
        idCurso: 3,
        montoMatricula: 0,
        precio: 240,
        numeroCuotas: 2,
        frecuencia: 'MENSUAL',
      },
    ],
    cronogramas: [],
    cuotas: [],
    pagos: [],
    anuncios: [
      {
        idAnuncio: 1,
        idCurso: 2,
        idUsuario: 2,
        titulo: 'Bienvenidos a BIM 2',
        contenido:
          'Revisen el módulo 1 antes de la primera clase en vivo. Necesitarán Revit 2025 instalado y el archivo de plantilla que está en materiales.',
        fechaPublicacion: enDias(-9),
        fechaExpiracion: null,
        imagenUrl: null,
      },
      {
        idAnuncio: 2,
        idCurso: 2,
        idUsuario: 2,
        titulo: 'Práctica calificada 1 disponible',
        contenido:
          'Ya pueden rendir la práctica calificada del módulo 1. Tienen 2 intentos y 30 minutos.',
        fechaPublicacion: enDias(-2),
        fechaExpiracion: enDias(10),
        imagenUrl: null,
      },
    ],
  }

  // Contenido de BIM 2 (curso en curso) y BIM 1.
  let idMod = 1
  let idLec = 1
  const contenido: Record<
    number,
    { titulo: string; lecciones: [string, TipoLeccion, number][] }[]
  > = {
    1: [
      {
        titulo: 'Introducción a BIM y Revit',
        lecciones: [
          ['¿Qué es BIM?', 'VIDEO', 12],
          ['Interfaz de Revit', 'VIDEO', 18],
          ['Configuración del proyecto', 'DOCUMENTO', 10],
        ],
      },
      {
        titulo: 'Modelado de arquitectura',
        lecciones: [
          ['Muros y puertas', 'VIDEO', 25],
          ['Pisos, techos y escaleras', 'VIDEO', 30],
        ],
      },
    ],
    2: [
      {
        titulo: 'Fundamentos del modelado estructural',
        lecciones: [
          ['Flujo de trabajo arquitectura-estructuras', 'VIDEO', 15],
          ['Ejes, niveles y rejillas', 'VIDEO', 20],
          ['Lectura recomendada: norma E.060', 'ENLACE', 10],
          ['Resumen del módulo', 'TEXTO', 5],
        ],
      },
      {
        titulo: 'Elementos estructurales',
        lecciones: [
          ['Columnas y vigas', 'VIDEO', 28],
          ['Losas aligeradas', 'VIDEO', 32],
          ['Cimentaciones', 'DOCUMENTO', 15],
        ],
      },
      {
        titulo: 'Coordinación BIM',
        lecciones: [
          ['Vínculos entre modelos', 'VIDEO', 22],
          ['Detección de interferencias', 'VIDEO', 26],
        ],
      },
    ],
    3: [
      {
        titulo: 'Primeros pasos en AutoCAD',
        lecciones: [['Interfaz y comandos básicos', 'VIDEO', 20]],
      },
    ],
  }
  for (const [idCursoStr, mods] of Object.entries(contenido)) {
    const idCurso = Number(idCursoStr)
    mods.forEach((m, i) => {
      const idModulo = idMod++
      db.modulos.push({ idModulo, idCurso, titulo: m.titulo, descripcion: null, orden: i + 1 })
      m.lecciones.forEach(([titulo, tipo, min], j) => {
        db.lecciones.push({
          idLeccion: idLec++,
          idModulo,
          idCurso,
          titulo,
          tipo,
          duracionMinutos: min,
          orden: j + 1,
          contenido:
            tipo === 'TEXTO'
              ? 'En este módulo vimos cómo se organiza un modelo estructural: niveles, ejes y la relación con el modelo de arquitectura. Antes de seguir, verifica que tu plantilla tenga las unidades en metros.'
              : null,
          urlContenido:
            tipo === 'VIDEO'
              ? 'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4'
              : tipo === 'ENLACE'
                ? 'https://www.gob.pe/institucion/vivienda/normas-legales'
                : tipo === 'DOCUMENTO'
                  ? 'https://example.com/material.pdf'
                  : null,
        })
      })
    })
  }
  db.materiales.push(
    {
      idMaterial: 4,
      idCurso: 2,
      idLeccion: 12,
      idSesion: null,
      titulo: 'Detalle de zapatas (DWG)',
      url: '#',
      tipoArchivo: 'DWG',
    },
    {
      idMaterial: 1,
      idCurso: 2,
      idLeccion: null,
      idSesion: null,
      titulo: 'Plantilla estructural Revit 2025',
      url: '#',
      tipoArchivo: 'RTE',
    },
    {
      idMaterial: 2,
      idCurso: 2,
      idLeccion: 6,
      idSesion: null,
      titulo: 'Planos del proyecto ejemplo',
      url: '#',
      tipoArchivo: 'PDF',
    },
    {
      idMaterial: 3,
      idCurso: 2,
      idLeccion: null,
      idSesion: 1,
      titulo: 'Diapositivas clase 1',
      url: '#',
      tipoArchivo: 'PDF',
    },
  )

  // Progreso en BIM 2.
  const leccionesBim2 = db.lecciones.filter((l) => l.idCurso === 2)
  leccionesBim2.slice(0, 5).forEach((l) =>
    db.progreso.push({
      idMatricula: 4,
      idLeccion: l.idLeccion,
      completada: true,
      fechaCompletado: enDias(-6),
    }),
  )
  leccionesBim2.slice(0, 2).forEach((l) =>
    db.progreso.push({
      idMatricula: 5,
      idLeccion: l.idLeccion,
      completada: true,
      fechaCompletado: enDias(-7),
    }),
  )
  db.lecciones
    .filter((l) => l.idCurso === 1)
    .forEach((l) => {
      db.progreso.push({
        idMatricula: 1,
        idLeccion: l.idLeccion,
        completada: true,
        fechaCompletado: enDias(-20),
      })
    })

  // Sesiones en vivo.
  db.sesiones.push(
    ses(
      1,
      2,
      1,
      'Clase 1: Flujo arquitectura-estructuras',
      -7,
      'FINALIZADA',
      'https://example.com/grabacion-clase-1',
      true,
    ),
    ses(2, 2, 1, 'Clase 2: Columnas, vigas y losas', -3, 'FINALIZADA', null, false),
    ses(3, 2, 2, 'Clase 3: Metrados desde el modelo', 0, 'PROGRAMADA', null, false, 15),
    ses(4, 2, 1, 'Clase 4: Coordinación y Navisworks', 9, 'PROGRAMADA', null, false),
  )
  db.asistencias.push(
    { idSesion: 1, idMatricula: 4, estado: 'PRESENTE' },
    { idSesion: 1, idMatricula: 5, estado: 'TARDANZA' },
    { idSesion: 2, idMatricula: 4, estado: 'PRESENTE' },
    { idSesion: 2, idMatricula: 5, estado: 'AUSENTE' },
  )

  // Evaluaciones de BIM 2.
  db.evaluaciones.push(
    {
      idEvaluacion: 1,
      idCurso: 2,
      titulo: 'Práctica calificada 1: Fundamentos',
      descripcion: 'Preguntas sobre el flujo de trabajo estructural y la configuración del modelo.',
      tipo: 'PRACTICA',
      fechaInicio: enDias(-2),
      fechaFin: enDias(10),
      duracionMinutos: 30,
      puntajeMaximo: 20,
      notaMinima: 12,
      intentosPermitidos: 2,
      estado: 'PUBLICADA',
      preguntas: [
        {
          idPregunta: 1,
          enunciado: '¿Qué elemento define las alturas de referencia de un modelo en Revit?',
          tipo: 'OPCION_UNICA',
          puntaje: 5,
          orden: 1,
          alternativas: [
            { idAlternativa: 1, texto: 'Los niveles', esCorrecta: true, orden: 1 },
            { idAlternativa: 2, texto: 'Las rejillas', esCorrecta: false, orden: 2 },
            { idAlternativa: 3, texto: 'Los planos de referencia', esCorrecta: false, orden: 3 },
          ],
        },
        {
          idPregunta: 2,
          enunciado: 'Marca los elementos que se modelan con categorías estructurales.',
          tipo: 'OPCION_MULTIPLE',
          puntaje: 5,
          orden: 2,
          alternativas: [
            { idAlternativa: 4, texto: 'Columnas estructurales', esCorrecta: true, orden: 1 },
            { idAlternativa: 5, texto: 'Vigas', esCorrecta: true, orden: 2 },
            { idAlternativa: 6, texto: 'Puertas', esCorrecta: false, orden: 3 },
            { idAlternativa: 7, texto: 'Mobiliario', esCorrecta: false, orden: 4 },
          ],
        },
        {
          idPregunta: 3,
          enunciado: '¿Qué ventaja tiene vincular el modelo de arquitectura en lugar de copiarlo?',
          tipo: 'OPCION_UNICA',
          puntaje: 4,
          orden: 3,
          alternativas: [
            {
              idAlternativa: 8,
              texto: 'Los cambios de arquitectura se reflejan al recargar el vínculo',
              esCorrecta: true,
              orden: 1,
            },
            { idAlternativa: 9, texto: 'El archivo pesa más', esCorrecta: false, orden: 2 },
          ],
        },
        {
          idPregunta: 4,
          enunciado: 'Explica con tus palabras qué es una interferencia y cómo la detectarías.',
          tipo: 'ABIERTA',
          puntaje: 6,
          orden: 4,
          alternativas: [],
        },
      ],
    },
    {
      idEvaluacion: 2,
      idCurso: 2,
      titulo: 'Examen parcial',
      descripcion: 'Evaluación de los módulos 1 y 2.',
      tipo: 'EXAMEN',
      fechaInicio: enDias(15),
      fechaFin: enDias(16),
      duracionMinutos: 60,
      puntajeMaximo: 20,
      notaMinima: 12,
      intentosPermitidos: 1,
      estado: 'BORRADOR',
      preguntas: [
        {
          idPregunta: 5,
          enunciado: '¿Qué tipo de losa es más común en viviendas en el Perú?',
          tipo: 'OPCION_UNICA',
          puntaje: 10,
          orden: 1,
          alternativas: [
            { idAlternativa: 10, texto: 'Losa aligerada', esCorrecta: true, orden: 1 },
            { idAlternativa: 11, texto: 'Losa postensada', esCorrecta: false, orden: 2 },
          ],
        },
      ],
    },
    {
      idEvaluacion: 3,
      idCurso: 2,
      titulo: 'Cuestionario: metrados desde el modelo',
      descripcion: 'Repaso rápido de la clase 3.',
      tipo: 'CUESTIONARIO',
      fechaInicio: enDias(3),
      fechaFin: enDias(4),
      duracionMinutos: 15,
      puntajeMaximo: 20,
      notaMinima: 11,
      intentosPermitidos: 2,
      estado: 'PUBLICADA',
      preguntas: [
        {
          idPregunta: 50,
          enunciado: '¿Qué herramienta de Revit genera las tablas de metrados?',
          tipo: 'OPCION_UNICA',
          puntaje: 10,
          orden: 1,
          alternativas: [
            {
              idAlternativa: 50,
              texto: 'Tablas de planificación (Schedules)',
              esCorrecta: true,
              orden: 1,
            },
            { idAlternativa: 51, texto: 'Vistas de detalle', esCorrecta: false, orden: 2 },
          ],
        },
        {
          idPregunta: 51,
          enunciado: '¿En qué unidad se metra el concreto de una losa?',
          tipo: 'OPCION_UNICA',
          puntaje: 10,
          orden: 2,
          alternativas: [
            { idAlternativa: 52, texto: 'm³', esCorrecta: true, orden: 1 },
            { idAlternativa: 53, texto: 'm²', esCorrecta: false, orden: 2 },
          ],
        },
      ],
    },
  )
  db.intentos.push({
    idIntento: 1,
    idEvaluacion: 1,
    idMatricula: 5,
    numeroIntento: 1,
    fechaInicio: enDias(-1, -1),
    fechaEntrega: enDias(-1),
    puntajeObtenido: null,
    estado: 'ENTREGADO',
    respuestas: [
      {
        idRespuesta: 1,
        idPregunta: 1,
        idsAlternativas: [1],
        textoRespuesta: null,
        puntaje: 5,
        observacion: null,
      },
      {
        idRespuesta: 2,
        idPregunta: 2,
        idsAlternativas: [4, 5],
        textoRespuesta: null,
        puntaje: 5,
        observacion: null,
      },
      {
        idRespuesta: 3,
        idPregunta: 3,
        idsAlternativas: [9],
        textoRespuesta: null,
        puntaje: 0,
        observacion: null,
      },
      {
        idRespuesta: 4,
        idPregunta: 4,
        idsAlternativas: [],
        textoRespuesta:
          'Una interferencia es cuando dos elementos de distintas especialidades ocupan el mismo espacio, por ejemplo una tubería que atraviesa una viga. Se detecta vinculando los modelos y usando la herramienta de comprobación de interferencias.',
        puntaje: null,
        observacion: null,
      },
    ],
  })

  // Un caso de cada situación: al día, atrasado, con pago por verificar y pagado por completo.
  cronograma(db, 1, delPrograma(1), 1, -55, [0, 0])
  cronograma(db, 2, delPrograma(1), 4, -70, [0, 6])
  cronograma(db, 3, delPrograma(2), 2, -28, [0], { medio: 'YAPE', numeroOperacion: '08841527' })
  cronograma(db, 4, delPrograma(2), 3, -100, [0, 0, 0, 0])
  cronograma(db, 5, { idPrograma: null, idCurso: 3 }, 2, -28, [0])

  return db
}

function u(
  idUsuario: number,
  nombres: string,
  apellidos: string,
  correo: string,
  roles: Rol[],
  idTipoDocumento: number | null,
  numeroDocumento: string | null,
): UsuarioDb {
  return {
    idUsuario,
    nombres,
    apellidos,
    correo,
    password: PASSWORD_DEMO,
    telefono: null,
    idTipoDocumento,
    numeroDocumento,
    razonSocial: null,
    fotoUrl: null,
    estado: 'ACTIVO',
    roles,
    ultimoAcceso: null,
  }
}

function mat(
  idMatricula: number,
  idCurso: number,
  idEstudiante: number,
  dias: number,
  estado: EstadoMatricula,
  notaFinal: number | null = null,
  resultado: ResultadoMatricula = 'PENDIENTE',
  diasFin: number | null = null,
): Db['matriculas'][number] {
  return {
    idMatricula,
    idCurso,
    idEstudiante,
    fechaMatricula: enDias(dias),
    estado,
    notaFinal,
    resultado,
    fechaFinalizacion: diasFin === null ? null : enDias(diasFin),
  }
}

function ses(
  idSesion: number,
  idCurso: number,
  idDocente: number,
  titulo: string,
  dias: number,
  estado: EstadoSesion,
  urlGrabacion: string | null,
  grabacionVisible: boolean,
  /** Si se indica, la sesión empieza dentro de estos minutos (para mostrar la alerta de clase). */
  enMinutos?: number,
): Db['sesiones'][number] {
  // 7:00 p. m. de Lima = 00:00 UTC del día siguiente.
  const base = new Date(Date.now() + dias * DIA)
  base.setUTCHours(24, 0, 0, 0)
  if (enMinutos !== undefined) base.setTime(Date.now() + enMinutos * 60_000)
  return {
    idSesion,
    idCurso,
    idDocente,
    titulo,
    plataforma: 'JITSI',
    enlace: `https://meet.jit.si/edp-bim2-clase-${idSesion}`,
    fechaInicio: base.toISOString(),
    fechaFin: new Date(base.getTime() + 2 * 3_600_000).toISOString(),
    estado,
    urlGrabacion,
    grabacionVisible,
  }
}

const delPrograma = (idPrograma: number) => ({ idPrograma, idCurso: null })

/**
 * Cronograma de ejemplo cuyo primer vencimiento fue hace `-dias`. `pagadas` trae, por cada cuota
 * pagada, los días de atraso con que se pagó; `porVerificar` informa el pago de la siguiente.
 */
function cronograma(
  db: Db,
  idCronograma: number,
  concepto: Pick<Db['planesPago'][number], 'idPrograma' | 'idCurso'>,
  idEstudiante: number,
  dias: number,
  pagadas: number[],
  porVerificar?: { medio: MedioPago; numeroOperacion: string },
) {
  const plan = db.planesPago.find(
    (p) => p.idPrograma === concepto.idPrograma && p.idCurso === concepto.idCurso,
  )!
  db.cronogramas.push({
    idCronograma,
    ...concepto,
    idEstudiante,
    estado: 'VIGENTE',
    cursosDeshabilitados: false,
    fechaCreacion: enDias(dias),
  })
  const idUsuario = db.estudiantes.find((e) => e.idEstudiante === idEstudiante)!.idUsuario
  const primero = hoyEnLima(new Date(enDias(dias)))
  planificarCuotas(plan, primero).forEach((c, i) => {
    const idCuota = db.cuotas.length + 1
    db.cuotas.push({ idCuota, idCronograma, ...c })
    const atraso = pagadas[i]
    const enRevision = i === pagadas.length ? porVerificar : undefined
    if (atraso === undefined && !enRevision) return
    const pagado = new Date(Date.parse(`${c.fechaVencimiento}T17:00:00Z`) + (atraso ?? 0) * DIA)
    const fecha = new Date(Math.min(pagado.getTime(), ahora()))
    db.pagos.push({
      idPago: db.pagos.length + 1,
      idCuota,
      monto: c.monto,
      medio: 'TRANSFERENCIA',
      numeroOperacion: String(730_000 + idCuota * 137),
      fechaPago: hoyEnLima(fecha),
      comprobanteUrl: null,
      estado: enRevision ? 'POR_VERIFICAR' : 'VERIFICADO',
      observacion: null,
      registradoPor: idUsuario,
      fechaRegistro: fecha.toISOString(),
      revisadoPor: enRevision ? null : 1,
      fechaRevision: enRevision ? null : fecha.toISOString(),
      ...enRevision,
    })
  })
}
