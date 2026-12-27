/**
 * API simulado: responde las mismas rutas que tendrá el backend NestJS (/api/v1),
 * con las mismas reglas que hoy garantizan los triggers de MySQL. Sirve para
 * desarrollar y demostrar el frontend antes de que exista el API real.
 */
import {
  type Anuncio,
  type Asistencia,
  type Certificado,
  type CodigoError,
  type ConceptoPago,
  type Cronograma,
  type Curso,
  type Evaluacion,
  type EventoAgenda,
  type GuardarAsistenciasInput,
  type Intento,
  type Matricula,
  type Modulo,
  type PlanPagoFormInput,
  type RegistroAsistencia,
  type RespuestaPorCalificar,
  type Rol,
  type Sesion,
  type Usuario,
  TRANSICIONES_MATRICULA,
  armarCronograma,
  conceptoDe,
  cursoSegunRol,
  esDniValido,
  esRucValido,
  exigeOperacion,
  mismoConcepto,
  hoyEnLima,
  planAlMatricular,
  planificarCuotas,
  puedePasarLista,
  validarPuntajes,
} from '@escuela/shared'
import { ApiError } from '@/lib/api-error'
import { type Db, type IntentoDb, crearDbInicial } from './datos'
import { consultarReniec, consultarSunat } from './padrones'

const CLAVE_STORAGE = 'escuela-digital-mock-db-v3'

class ErrorMock extends Error {
  constructor(
    public status: number,
    public codigo: CodigoError,
    mensaje: string,
    public detalles?: Record<string, string[]>,
  ) {
    super(mensaje)
  }
}

let db: Db = cargar()

function cargar(): Db {
  try {
    const guardado = globalThis.localStorage?.getItem(CLAVE_STORAGE)
    // Las tablas agregadas después de guardar toman sus datos iniciales.
    if (guardado) return { ...crearDbInicial(), ...(JSON.parse(guardado) as Db) }
  } catch {
    /* sin almacenamiento */
  }
  return crearDbInicial()
}
function guardar() {
  try {
    globalThis.localStorage?.setItem(CLAVE_STORAGE, JSON.stringify(db))
  } catch {
    /* sin almacenamiento */
  }
}
export function reiniciarDatosMock() {
  db = crearDbInicial()
  guardar()
}

const nuevoId = () => ++db.secuencia
const ahoraIso = () => new Date().toISOString()

// ---------- Helpers de dominio ----------

function nombreUsuario(idUsuario: number) {
  const usr = db.usuarios.find((x) => x.idUsuario === idUsuario)
  return usr ? `${usr.nombres} ${usr.apellidos}` : '—'
}
function usuarioPublico(idUsuario: number): Usuario {
  const usr = db.usuarios.find((x) => x.idUsuario === idUsuario)
  if (!usr) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Usuario no encontrado')
  const { password: _p, ...resto } = usr
  return resto
}
function docenteDe(idUsuario: number) {
  return db.docentes.find((d) => d.idUsuario === idUsuario)
}
function estudianteDe(idUsuario: number) {
  return db.estudiantes.find((e) => e.idUsuario === idUsuario)
}
function nombreDocente(idDocente: number) {
  const d = db.docentes.find((x) => x.idDocente === idDocente)
  return d ? nombreUsuario(d.idUsuario) : '—'
}
function nombreEstudiante(idEstudiante: number) {
  const e = db.estudiantes.find((x) => x.idEstudiante === idEstudiante)
  return e ? nombreUsuario(e.idUsuario) : '—'
}
function cursoPorId(idCurso: number) {
  const c = db.cursos.find((x) => x.idCurso === idCurso)
  if (!c) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Curso no encontrado')
  return c
}
function aCurso(c: Db['cursos'][number]): Curso {
  const prog = c.idPrograma ? db.programas.find((p) => p.idPrograma === c.idPrograma) : undefined
  const matriculasActivas = db.matriculas.filter(
    (m) => m.idCurso === c.idCurso && m.estado === 'ACTIVA',
  ).length
  return {
    ...c,
    programa: prog ? { idPrograma: prog.idPrograma, nombre: prog.nombre } : null,
    matriculasActivas,
    cupoLleno: matriculasActivas >= c.capacidadMaxima,
    prerrequisitos: c.prerrequisitos.map((id) => {
      const p = cursoPorId(id)
      return { idCurso: p.idCurso, codigo: p.codigo, nombre: p.nombre }
    }),
    docentes: c.docentes.map((d) => {
      const doc = db.docentes.find((x) => x.idDocente === d.idDocente)!
      return {
        idDocente: d.idDocente,
        idUsuario: doc.idUsuario,
        nombreCompleto: nombreUsuario(doc.idUsuario),
        especialidad: doc.especialidad,
        fotoUrl: db.usuarios.find((x) => x.idUsuario === doc.idUsuario)?.fotoUrl ?? null,
        esResponsable: d.esResponsable,
      }
    }),
  }
}
function porcentajeAvance(idMatricula: number, idCurso: number) {
  const lecciones = db.lecciones.filter((l) => l.idCurso === idCurso)
  if (lecciones.length === 0) return 0
  const hechas = db.progreso.filter(
    (p) =>
      p.idMatricula === idMatricula &&
      p.completada &&
      lecciones.some((l) => l.idLeccion === p.idLeccion),
  ).length
  return Math.round((1000 * hechas) / lecciones.length) / 10
}
function aMatricula(m: Db['matriculas'][number]): Matricula {
  const c = cursoPorId(m.idCurso)
  return {
    ...m,
    estudiante: nombreEstudiante(m.idEstudiante),
    curso: { codigo: c.codigo, nombre: c.nombre },
    porcentajeAvance: porcentajeAvance(m.idMatricula, m.idCurso),
    deshabilitadaPorPago: cursoDeshabilitado(m.idEstudiante, m.idCurso),
  }
}
function aModulos(idCurso: number): Modulo[] {
  return db.modulos
    .filter((m) => m.idCurso === idCurso)
    .sort((a, b) => a.orden - b.orden)
    .map((m) => ({
      ...m,
      lecciones: db.lecciones
        .filter((l) => l.idModulo === m.idModulo)
        .sort((a, b) => a.orden - b.orden)
        .map(({ idCurso: _c, ...l }) => l),
    }))
}
function aSesion(s: Db['sesiones'][number], ocultarGrabacion: boolean): Sesion {
  const { idDocente, ...resto } = s
  return {
    ...resto,
    docente: nombreDocente(idDocente),
    urlGrabacion: ocultarGrabacion && !s.grabacionVisible ? null : s.urlGrabacion,
  }
}
function aEvaluacion(e: Db['evaluaciones'][number], sinRespuestas: boolean): Evaluacion {
  return {
    ...e,
    preguntas: [...e.preguntas]
      .sort((a, b) => a.orden - b.orden)
      .map((p) => ({
        ...p,
        // Nunca enviar es_correcta al alumno.
        alternativas: p.alternativas.map((a) =>
          sinRespuestas ? { ...a, esCorrecta: undefined } : a,
        ),
      })),
  }
}
function aIntento(i: IntentoDb): Intento {
  const m = db.matriculas.find((x) => x.idMatricula === i.idMatricula)!
  const { respuestas: _r, ...resto } = i
  return { ...resto, estudiante: nombreEstudiante(m.idEstudiante) }
}
function aCertificado(c: Db['certificados'][number]): Certificado {
  const m = db.matriculas.find((x) => x.idMatricula === c.idMatricula)!
  const curso = cursoPorId(m.idCurso)
  return {
    ...c,
    curso: curso.nombre,
    notaFinal: m.notaFinal ?? 0,
    urlPdf: null, // El API real devolverá la URL del PDF en S3/R2; en el simulado se genera en el navegador.
  }
}
function aAnuncio(a: Db['anuncios'][number]): Anuncio {
  const { idUsuario, ...resto } = a
  return { ...resto, autor: nombreUsuario(idUsuario) }
}

/** Docente asignado al curso (curso_docentes). */
function exigirDocenteDelCurso(idUsuario: number, idCurso: number, soloResponsable = false) {
  const doc = docenteDe(idUsuario)
  const asign = doc && cursoPorId(idCurso).docentes.find((d) => d.idDocente === doc.idDocente)
  if (!asign || (soloResponsable && !asign.esResponsable)) {
    throw new ErrorMock(
      403,
      'SIN_PERMISO',
      soloResponsable
        ? 'Solo el docente responsable puede hacer esto'
        : 'No estás asignado a este curso',
    )
  }
  return doc
}
/** El administrador cerró el curso, o todo su programa, por pagos pendientes. */
function cursoDeshabilitado(idEstudiante: number, idCurso: number) {
  const { idPrograma } = cursoPorId(idCurso)
  return db.cronogramas.some(
    (c) =>
      c.idEstudiante === idEstudiante &&
      (c.idCurso ? c.idCurso === idCurso : c.idPrograma === idPrograma) &&
      c.estado === 'VIGENTE' &&
      c.cursosDeshabilitados,
  )
}
function exigirCursoHabilitado(idEstudiante: number, idCurso: number) {
  if (cursoDeshabilitado(idEstudiante, idCurso))
    throw new ErrorMock(
      403,
      'SIN_PERMISO',
      'Este curso está deshabilitado por pagos pendientes. Revisa "Mis pagos".',
    )
}
function matriculaActivaDe(idUsuario: number, idCurso: number) {
  const est = estudianteDe(idUsuario)
  const m =
    est && db.matriculas.find((x) => x.idEstudiante === est.idEstudiante && x.idCurso === idCurso)
  if (!m) throw new ErrorMock(403, 'SIN_PERMISO', 'No estás matriculado en este curso')
  exigirCursoHabilitado(m.idEstudiante, idCurso)
  return m
}
/** Acceso de lectura a un curso: admin, docente asignado o estudiante matriculado. */
function exigirAccesoCurso(usr: Usuario, idCurso: number) {
  if (usr.roles.includes('ADMIN')) return
  if (usr.roles.includes('DOCENTE')) {
    const doc = docenteDe(usr.idUsuario)
    if (doc && cursoPorId(idCurso).docentes.some((d) => d.idDocente === doc.idDocente)) return
  }
  matriculaActivaDe(usr.idUsuario, idCurso)
}

/** trg_validar_capacidad_*: cuenta matrículas ACTIVAS (con bloqueo en la base real). */
function validarCupo(idCurso: number) {
  const c = cursoPorId(idCurso)
  const activas = db.matriculas.filter((m) => m.idCurso === idCurso && m.estado === 'ACTIVA').length
  if (activas >= c.capacidadMaxima)
    throw new ErrorMock(409, 'CUPO_LLENO', 'El curso alcanzó su capacidad máxima')
}
/** trg_validar_prerrequisitos */
function validarPrerrequisitos(idEstudiante: number, idCurso: number) {
  const faltan = cursoPorId(idCurso).prerrequisitos.filter(
    (req) =>
      !db.matriculas.some(
        (m) => m.idEstudiante === idEstudiante && m.idCurso === req && m.resultado === 'APROBADO',
      ),
  )
  if (faltan.length) {
    const nombres = faltan.map((id) => cursoPorId(id).codigo).join(', ')
    throw new ErrorMock(
      409,
      'PRERREQUISITOS_PENDIENTES',
      `El estudiante no ha aprobado los cursos prerrequisito (${nombres})`,
    )
  }
}
/** Worker de certificados + triggers de emisión y anulación. */
function sincronizarCertificado(m: Db['matriculas'][number]) {
  const emitido = db.certificados.find(
    (c) => c.idMatricula === m.idMatricula && c.estado === 'EMITIDO',
  )
  if (m.resultado !== 'APROBADO') {
    if (emitido) emitido.estado = 'ANULADO' // trg_matricula_anular_certificado
    return
  }
  if (emitido) return
  const est = db.estudiantes.find((e) => e.idEstudiante === m.idEstudiante)!
  const usr = db.usuarios.find((x) => x.idUsuario === est.idUsuario)!
  if (!usr.idTipoDocumento || !usr.numeroDocumento) return // trg_certificado_validar_insert lo rechazaría
  const tipo = db.tiposDocumento.find((t) => t.idTipoDocumento === usr.idTipoDocumento)!
  const curso = cursoPorId(m.idCurso)
  db.certificados.push({
    idCertificado: nuevoId(),
    idMatricula: m.idMatricula,
    codigoValidacion: `EDP-${curso.codigo.replace(/-/g, '')}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    nombreEstudiante: `${usr.nombres} ${usr.apellidos}`,
    tipoDocumento: tipo.codigo,
    numeroDocumento: usr.numeroDocumento,
    fechaEmision: ahoraIso(),
    estado: 'EMITIDO',
  })
}
function recalcularIntento(i: IntentoDb) {
  if (i.respuestas.some((r) => r.puntaje === null)) return
  i.puntajeObtenido = i.respuestas.reduce((s, r) => s + (r.puntaje ?? 0), 0)
  i.estado = 'CALIFICADO'
}
function autocalificar(i: IntentoDb) {
  const ev = db.evaluaciones.find((e) => e.idEvaluacion === i.idEvaluacion)!
  for (const p of ev.preguntas) {
    let r = i.respuestas.find((x) => x.idPregunta === p.idPregunta)
    if (!r) {
      r = {
        idRespuesta: nuevoId(),
        idPregunta: p.idPregunta,
        idsAlternativas: [],
        textoRespuesta: null,
        puntaje: null,
        observacion: null,
      }
      i.respuestas.push(r)
    }
    if (p.tipo === 'ABIERTA') {
      if (!r.textoRespuesta?.trim()) r.puntaje = 0
      continue
    }
    const correctas = p.alternativas
      .filter((a) => a.esCorrecta)
      .map((a) => a.idAlternativa)
      .sort()
    const marcadas = [...r.idsAlternativas].sort()
    r.puntaje =
      correctas.length === marcadas.length && correctas.every((c, k) => c === marcadas[k])
        ? p.puntaje
        : 0
  }
  recalcularIntento(i)
}

// ---------- Router ----------

interface Ctx {
  params: Record<string, string>
  query: URLSearchParams
  body: any
  usuario: Usuario | null
}
type Handler = (ctx: Ctx) => unknown

const rutas: {
  metodo: string
  patron: RegExp
  claves: string[]
  handler: Handler
  roles?: Rol[] | 'auth'
}[] = []

function ruta(metodo: string, patron: string, roles: Rol[] | 'auth' | undefined, handler: Handler) {
  const claves: string[] = []
  const re = new RegExp(
    '^' +
      patron.replace(/:(\w+)/g, (_, k: string) => {
        claves.push(k)
        return '([^/]+)'
      }) +
      '$',
  )
  rutas.push({ metodo, patron: re, claves, handler, roles })
}

const yo = (ctx: Ctx) => ctx.usuario!
const num = (v: string | undefined) => Number(v)

// ---- auth ----
ruta('POST', '/auth/login', undefined, ({ body }) => {
  const usr = db.usuarios.find((x) => x.correo.toLowerCase() === String(body.correo).toLowerCase())
  if (!usr || usr.password !== body.password) {
    throw new ErrorMock(401, 'CREDENCIALES_INVALIDAS', 'Correo o contraseña incorrectos')
  }
  if (usr.estado !== 'ACTIVO') {
    throw new ErrorMock(
      403,
      'CUENTA_INACTIVA',
      `Tu cuenta está ${usr.estado.toLowerCase()}. Comunícate con la escuela.`,
    )
  }
  usr.ultimoAcceso = ahoraIso()
  return { accessToken: `mock.${usr.idUsuario}`, usuario: usuarioPublico(usr.idUsuario) }
})
ruta('POST', '/auth/registro', undefined, ({ body }) => {
  if (db.usuarios.some((x) => x.correo.toLowerCase() === String(body.correo).toLowerCase())) {
    throw new ErrorMock(409, 'DUPLICADO', 'Ya existe una cuenta con ese correo')
  }
  validarDocumentoUnico(body.idTipoDocumento, body.numeroDocumento)
  const idUsuario = nuevoId()
  db.usuarios.push({
    idUsuario,
    nombres: body.nombres,
    apellidos: body.apellidos,
    correo: body.correo,
    password: body.password,
    telefono: body.telefono || null,
    idTipoDocumento: body.idTipoDocumento ?? null,
    numeroDocumento: body.numeroDocumento || null,
    razonSocial: body.razonSocial || null,
    fotoUrl: null,
    estado: 'ACTIVO',
    roles: ['ESTUDIANTE'],
    ultimoAcceso: ahoraIso(),
  })
  db.estudiantes.push({ idEstudiante: nuevoId(), idUsuario })
  return { accessToken: `mock.${idUsuario}`, usuario: usuarioPublico(idUsuario) }
})
ruta('POST', '/auth/recuperar', undefined, () => ({ ok: true }))
ruta('POST', '/auth/logout', undefined, () => ({ ok: true }))
ruta('GET', '/auth/yo', 'auth', (ctx) => yo(ctx))
ruta('POST', '/auth/cambiar-password', 'auth', (ctx) => {
  const usr = db.usuarios.find((x) => x.idUsuario === yo(ctx).idUsuario)!
  if (usr.password !== ctx.body.passwordActual) {
    throw new ErrorMock(422, 'VALIDACION', 'La contraseña actual no es correcta')
  }
  usr.password = ctx.body.password
  return { ok: true }
})
ruta('PATCH', '/auth/perfil', 'auth', (ctx) => {
  const usr = db.usuarios.find((x) => x.idUsuario === yo(ctx).idUsuario)!
  const b = ctx.body
  validarDocumentoUnico(b.idTipoDocumento, b.numeroDocumento, usr.idUsuario)
  Object.assign(usr, {
    nombres: b.nombres,
    apellidos: b.apellidos,
    telefono: b.telefono || null,
    idTipoDocumento: b.idTipoDocumento ?? null,
    numeroDocumento: b.numeroDocumento || null,
    razonSocial: b.razonSocial || null,
  })
  return usuarioPublico(usr.idUsuario)
})

function validarDocumentoUnico(
  idTipo: number | null | undefined,
  numero: string | null | undefined,
  excepto?: number,
) {
  if (!idTipo || !numero) return
  const tipo = db.tiposDocumento.find((t) => t.idTipoDocumento === idTipo)
  if (!tipo) throw new ErrorMock(422, 'REFERENCIA_INVALIDA', 'Tipo de documento no válido')
  const previo = excepto ? db.usuarios.find((x) => x.idUsuario === excepto) : undefined
  if (!tipo.activo && previo?.idTipoDocumento !== idTipo) {
    throw new ErrorMock(422, 'VALIDACION', `El tipo de documento ${tipo.codigo} no está habilitado`)
  }
  if (tipo.codigo === 'DNI' && !esDniValido(numero)) {
    throw new ErrorMock(422, 'VALIDACION', 'El DNI tiene 8 dígitos')
  }
  if (tipo.codigo.startsWith('RUC')) {
    if (!esRucValido(numero)) throw new ErrorMock(422, 'VALIDACION', 'El RUC no es válido')
    if (!numero.startsWith(tipo.codigo.slice(3))) {
      throw new ErrorMock(
        422,
        'VALIDACION',
        `Un ${tipo.codigo} empieza con ${tipo.codigo.slice(3)}`,
      )
    }
  }
  if (tipo && numero.length > tipo.longitudMaxima) {
    throw new ErrorMock(
      422,
      'VALIDACION',
      `El ${tipo.codigo} tiene como máximo ${tipo.longitudMaxima} caracteres`,
    )
  }
  if (
    db.usuarios.some(
      (x) =>
        x.idUsuario !== excepto && x.idTipoDocumento === idTipo && x.numeroDocumento === numero,
    )
  ) {
    const mensaje = 'Ya existe un usuario con ese documento'
    throw new ErrorMock(409, 'DUPLICADO', mensaje, { numeroDocumento: [mensaje] })
  }
}

ruta('GET', '/tipos-documento', undefined, () => db.tiposDocumento.filter((t) => t.activo))
ruta('GET', '/admin/tipos-documento', ['ADMIN'], () =>
  db.tiposDocumento.map((t) => ({
    ...t,
    usuarios: db.usuarios.filter((x) => x.idTipoDocumento === t.idTipoDocumento).length,
  })),
)
ruta('PATCH', '/tipos-documento/:id', ['ADMIN'], ({ params, body }) => {
  const t = db.tiposDocumento.find((x) => x.idTipoDocumento === num(params.id))
  if (!t) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Tipo de documento no encontrado')
  t.activo = !!body.activo
  return t
})

/**
 * Consulta de identidad: RENIEC para DNI y SUNAT para RUC.
 * En producción la hace el API con un proveedor autorizado (nunca el navegador).
 */
ruta('GET', '/consultas/:tipo/:numero', undefined, ({ params }) => {
  const tipo = String(params.tipo).toUpperCase()
  const numero = String(params.numero)
  if (tipo === 'DNI') {
    if (!esDniValido(numero)) throw new ErrorMock(422, 'VALIDACION', 'El DNI tiene 8 dígitos')
    const r = consultarReniec(numero)
    if (!r) throw new ErrorMock(404, 'NO_ENCONTRADO', 'RENIEC no encontró ese DNI')
    return r
  }
  if (tipo === 'RUC10' || tipo === 'RUC20') {
    if (!esRucValido(numero))
      throw new ErrorMock(422, 'VALIDACION', 'El RUC no es válido (revisa el dígito verificador)')
    if (!numero.startsWith(tipo.slice(3)))
      throw new ErrorMock(422, 'VALIDACION', `Un ${tipo} empieza con ${tipo.slice(3)}`)
    const r = consultarSunat(numero)
    if (!r) throw new ErrorMock(404, 'NO_ENCONTRADO', 'SUNAT no encontró ese RUC')
    return r
  }
  throw new ErrorMock(422, 'VALIDACION', 'Solo se consultan DNI (RENIEC) y RUC (SUNAT)')
})

// ---- programas (módulos padre) ----
function aPrograma(p: Db['programas'][number], soloPublicados: boolean) {
  return {
    ...p,
    cursos: db.cursos
      .filter(
        (c) =>
          c.idPrograma === p.idPrograma &&
          (!soloPublicados || c.estado === 'PUBLICADO' || c.estado === 'EN_CURSO'),
      )
      .map((c) => ({ idCurso: c.idCurso, codigo: c.codigo, nombre: c.nombre })),
  }
}
ruta('GET', '/programas', undefined, () =>
  [...db.programas].sort((a, b) => a.orden - b.orden).map((p) => aPrograma(p, true)),
)
ruta('GET', '/admin/programas', ['ADMIN'], () =>
  [...db.programas].sort((a, b) => a.orden - b.orden).map((p) => aPrograma(p, false)),
)
ruta('POST', '/programas', ['ADMIN'], ({ body }) => {
  if (db.programas.some((p) => p.nombre.toLowerCase() === String(body.nombre).toLowerCase())) {
    throw new ErrorMock(409, 'DUPLICADO', 'Ya existe un programa con ese nombre')
  }
  const p = {
    idPrograma: nuevoId(),
    nombre: body.nombre,
    descripcion: body.descripcion || null,
    orden: db.programas.length + 1,
  }
  db.programas.push(p)
  return aPrograma(p, false)
})
ruta('PATCH', '/programas/:id', ['ADMIN'], ({ params, body }) => {
  const p = db.programas.find((x) => x.idPrograma === num(params.id))
  if (!p) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Programa no encontrado')
  p.nombre = body.nombre
  p.descripcion = body.descripcion || null
  return aPrograma(p, false)
})
ruta('DELETE', '/programas/:id', ['ADMIN'], ({ params }) => {
  const id = num(params.id)
  if (db.cursos.some((c) => c.idPrograma === id)) {
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'Primero mueve los cursos de este programa a otro')
  }
  if (db.cronogramas.some((c) => c.idPrograma === id)) {
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'El programa tiene cronogramas de pago')
  }
  db.planesPago = db.planesPago.filter((p) => p.idPrograma !== id)
  db.programas = db.programas.filter((p) => p.idPrograma !== id)
  return { ok: true }
})

// ---- catálogo público ----
// Las cifras de cupos solo se envían a docentes y admins.
ruta('GET', '/cursos', undefined, ({ query, usuario }) => {
  const q = (query.get('buscar') ?? '').toLowerCase()
  const nivel = query.get('nivel')
  const modalidad = query.get('modalidad')
  const programa = query.get('programa')
  return db.cursos
    .filter((c) => c.estado === 'PUBLICADO' || c.estado === 'EN_CURSO')
    .filter((c) => !modalidad || c.modalidad === modalidad)
    .filter((c) => !programa || c.idPrograma === Number(programa))
    .filter((c) => !q || c.nombre.toLowerCase().includes(q) || c.codigo.toLowerCase().includes(q))
    .filter((c) => !nivel || c.nivel === nivel)
    .map((c) => cursoSegunRol(aCurso(c), usuario?.roles))
})
ruta('GET', '/cursos/codigo/:codigo', undefined, ({ params, usuario }) => {
  const c = db.cursos.find((x) => x.codigo === params.codigo && x.estado !== 'BORRADOR')
  if (!c) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Curso no encontrado')
  return cursoSegunRol(aCurso(c), usuario?.roles)
})
ruta('GET', '/cursos/:id', 'auth', (ctx) => {
  const id = num(ctx.params.id)
  exigirAccesoCurso(yo(ctx), id)
  return cursoSegunRol(aCurso(cursoPorId(id)), yo(ctx).roles)
})

// ---- admin: cursos ----
ruta('GET', '/admin/cursos', ['ADMIN'], () => db.cursos.map(aCurso))
ruta('POST', '/cursos', ['ADMIN'], ({ body }) => {
  if (db.cursos.some((c) => c.codigo === body.codigo))
    throw new ErrorMock(409, 'DUPLICADO', 'Ya existe un curso con ese código')
  const c = {
    ...body,
    idCurso: nuevoId(),
    estado: 'BORRADOR',
    imagenUrl: null,
    prerrequisitos: [],
    docentes: [],
    descripcion: body.descripcion || null,
    idPrograma: body.idPrograma ?? null,
  }
  db.cursos.push(c)
  return aCurso(c)
})
ruta('PATCH', '/cursos/:id', ['ADMIN'], ({ params, body }) => {
  const c = cursoPorId(num(params.id))
  if (db.cursos.some((x) => x.codigo === body.codigo && x.idCurso !== c.idCurso)) {
    throw new ErrorMock(409, 'DUPLICADO', 'Ya existe un curso con ese código')
  }
  Object.assign(c, body)
  return aCurso(c)
})
ruta('POST', '/cursos/:id/publicar', ['ADMIN'], ({ params }) => {
  const c = cursoPorId(num(params.id))
  if (c.estado !== 'BORRADOR')
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'Solo se publica un curso en borrador')
  const faltas: string[] = []
  if (!c.docentes.some((d) => d.esResponsable)) faltas.push('un docente responsable')
  const mods = db.modulos.filter((m) => m.idCurso === c.idCurso)
  if (!mods.length) faltas.push('al menos un módulo')
  if (!db.lecciones.some((l) => l.idCurso === c.idCurso)) faltas.push('al menos una lección')
  if (faltas.length)
    throw new ErrorMock(409, 'REGLA_NEGOCIO', `Para publicar falta: ${faltas.join(', ')}`)
  c.estado = 'PUBLICADO'
  return aCurso(c)
})
ruta('POST', '/cursos/:id/cancelar', ['ADMIN'], ({ params }) => {
  const c = cursoPorId(num(params.id))
  if (c.estado === 'FINALIZADO' || c.estado === 'CANCELADO')
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'El curso ya terminó')
  c.estado = 'CANCELADO'
  return aCurso(c)
})
ruta('PUT', '/cursos/:id/docentes', ['ADMIN'], ({ params, body }) => {
  const c = cursoPorId(num(params.id))
  const lista = body.docentes as { idDocente: number; esResponsable: boolean }[]
  if (lista.filter((d) => d.esResponsable).length !== 1) {
    throw new ErrorMock(409, 'DUPLICADO', 'Debe haber exactamente un docente responsable')
  }
  c.docentes = lista
  return aCurso(c)
})
ruta('PUT', '/cursos/:id/prerrequisitos', ['ADMIN'], ({ params, body }) => {
  const c = cursoPorId(num(params.id))
  const ids = (body.idsCursos as number[]).map(Number)
  if (ids.includes(c.idCurso))
    throw new ErrorMock(422, 'RESTRICCION', 'Un curso no puede ser prerrequisito de sí mismo')
  // Regla [App]: evitar ciclos (A pide B y B pide A).
  const alcanza = (desde: number, buscado: number, vistos = new Set<number>()): boolean => {
    if (desde === buscado) return true
    if (vistos.has(desde)) return false
    vistos.add(desde)
    return cursoPorId(desde).prerrequisitos.some((p) => alcanza(p, buscado, vistos))
  }
  const ciclo = ids.find((id) => alcanza(id, c.idCurso))
  if (ciclo)
    throw new ErrorMock(
      409,
      'REGLA_NEGOCIO',
      `${cursoPorId(ciclo).codigo} ya depende de este curso: se formaría un ciclo`,
    )
  c.prerrequisitos = ids
  return aCurso(c)
})

// ---- admin: usuarios ----
ruta('GET', '/usuarios', ['ADMIN'], ({ query }) => {
  const q = (query.get('buscar') ?? '').toLowerCase()
  const rol = query.get('rol')
  return db.usuarios
    .filter((x) => !rol || x.roles.includes(rol as Rol))
    .filter(
      (x) =>
        !q ||
        `${x.nombres} ${x.apellidos} ${x.correo} ${x.numeroDocumento ?? ''}`
          .toLowerCase()
          .includes(q),
    )
    .map((x) => usuarioPublico(x.idUsuario))
})
ruta('POST', '/usuarios', ['ADMIN'], ({ body }) => {
  validarDocumentoUnico(body.idTipoDocumento, body.numeroDocumento)
  if (db.usuarios.some((x) => x.correo.toLowerCase() === String(body.correo).toLowerCase())) {
    throw new ErrorMock(409, 'DUPLICADO', 'Ya existe una cuenta con ese correo')
  }
  const idUsuario = nuevoId()
  db.usuarios.push({
    idUsuario,
    nombres: body.nombres,
    apellidos: body.apellidos,
    correo: body.correo,
    password: body.password,
    telefono: null,
    idTipoDocumento: body.idTipoDocumento ?? null,
    numeroDocumento: body.numeroDocumento || null,
    razonSocial: body.razonSocial || null,
    fotoUrl: body.fotoUrl || null,
    estado: 'ACTIVO',
    roles: [body.rol],
    ultimoAcceso: null,
  })
  // El API crea rol y perfil juntos.
  if (body.rol === 'DOCENTE')
    db.docentes.push({ idDocente: nuevoId(), idUsuario, especialidad: body.especialidad || null })
  if (body.rol === 'ESTUDIANTE') db.estudiantes.push({ idEstudiante: nuevoId(), idUsuario })
  return usuarioPublico(idUsuario)
})
ruta('PATCH', '/usuarios/:id/estado', ['ADMIN'], (ctx) => {
  const usr = db.usuarios.find((x) => x.idUsuario === num(ctx.params.id))
  if (!usr) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Usuario no encontrado')
  if (usr.idUsuario === yo(ctx).idUsuario)
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'No puedes cambiar el estado de tu propia cuenta')
  usr.estado = ctx.body.estado
  return usuarioPublico(usr.idUsuario)
})
ruta('GET', '/estudiantes', ['ADMIN'], ({ query }) => {
  const q = (query.get('buscar') ?? '').toLowerCase()
  return db.estudiantes
    .map((e) => ({ e, u: db.usuarios.find((x) => x.idUsuario === e.idUsuario)! }))
    .filter(({ u }) => u.estado === 'ACTIVO')
    .filter(
      ({ u }) =>
        !q ||
        `${u.nombres} ${u.apellidos} ${u.correo} ${u.numeroDocumento ?? ''}`
          .toLowerCase()
          .includes(q),
    )
    .map(({ e, u }) => ({
      idEstudiante: e.idEstudiante,
      nombreCompleto: `${u.nombres} ${u.apellidos}`,
      correo: u.correo,
      numeroDocumento: u.numeroDocumento,
    }))
})

/** El admin matricula estudiantes existentes. Las reglas de la base (cupo, prerrequisitos) siguen valiendo. */
ruta('POST', '/cursos/:id/matriculas', ['ADMIN'], ({ params, body }) => {
  const idCurso = num(params.id)
  const c = cursoPorId(idCurso)
  if (c.estado === 'FINALIZADO' || c.estado === 'CANCELADO') {
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'El curso ya terminó o fue cancelado')
  }
  return (body.idsEstudiantes as number[]).map((idEstudiante) => {
    const estudiante = nombreEstudiante(idEstudiante)
    try {
      const previa = db.matriculas.find(
        (m) => m.idEstudiante === idEstudiante && m.idCurso === idCurso,
      )
      if (previa?.estado === 'ACTIVA' || previa?.estado === 'FINALIZADA') {
        throw new ErrorMock(409, 'DUPLICADO', 'Ya está matriculado en este curso')
      }
      validarPrerrequisitos(idEstudiante, idCurso)
      validarCupo(idCurso)
      if (previa) previa.estado = 'ACTIVA'
      else
        db.matriculas.push({
          idMatricula: nuevoId(),
          idCurso,
          idEstudiante,
          fechaMatricula: ahoraIso(),
          estado: 'ACTIVA',
          notaFinal: null,
          resultado: 'PENDIENTE',
          fechaFinalizacion: null,
        })
      const mensaje = generarAlMatricular(idEstudiante, idCurso)
        ? 'Matriculado, con cronograma de pagos'
        : 'Matriculado'
      return { idEstudiante, estudiante, ok: true, mensaje }
    } catch (e) {
      return {
        idEstudiante,
        estudiante,
        ok: false,
        mensaje: e instanceof Error ? e.message : 'Error',
      }
    }
  })
})

// ---- códigos de verificación por correo (acciones sensibles del admin) ----
function enmascararCorreo(correo: string) {
  const [u = '', d = ''] = correo.split('@')
  return `${u.slice(0, 2)}${'•'.repeat(Math.max(1, u.length - 2))}@${d}`
}
ruta('POST', '/verificaciones', ['ADMIN'], (ctx) => {
  const usr = db.usuarios.find((x) => x.idUsuario === yo(ctx).idUsuario)!
  const codigo = String(Math.floor(100000 + Math.random() * 900000))
  db.codigosVerificacion = db.codigosVerificacion.filter((c) => c.idUsuario !== usr.idUsuario)
  db.codigosVerificacion.push({
    idUsuario: usr.idUsuario,
    codigo,
    accion: String(ctx.body.accion ?? ''),
    expira: new Date(Date.now() + 10 * 60_000).toISOString(),
    usado: false,
  })
  // El API real lo encola en BullMQ y lo envía por correo; aquí se devuelve para poder probarlo.
  return { enviadoA: enmascararCorreo(usr.correo), expiraEnMinutos: 10, codigoSimulado: codigo }
})
function consumirCodigo(idUsuario: number, codigo: string | undefined) {
  const c = db.codigosVerificacion.find((x) => x.idUsuario === idUsuario && !x.usado)
  if (!codigo || !c || c.codigo !== codigo) {
    throw new ErrorMock(422, 'VALIDACION', 'El código de verificación no es correcto')
  }
  if (c.expira < ahoraIso())
    throw new ErrorMock(422, 'VALIDACION', 'El código venció. Pide uno nuevo.')
  c.usado = true
}

ruta('GET', '/docentes', ['ADMIN'], () =>
  db.docentes.map((d) => ({
    idDocente: d.idDocente,
    idUsuario: d.idUsuario,
    nombreCompleto: nombreUsuario(d.idUsuario),
    especialidad: d.especialidad,
    fotoUrl: db.usuarios.find((x) => x.idUsuario === d.idUsuario)?.fotoUrl ?? null,
  })),
)
ruta('GET', '/admin/resumen', ['ADMIN'], () => ({
  usuarios: db.usuarios.length,
  estudiantes: db.estudiantes.length,
  docentes: db.docentes.length,
  cursosPublicados: db.cursos.filter((c) => c.estado === 'PUBLICADO' || c.estado === 'EN_CURSO')
    .length,
  cursosBorrador: db.cursos.filter((c) => c.estado === 'BORRADOR').length,
  matriculasActivas: db.matriculas.filter((m) => m.estado === 'ACTIVA').length,
  certificadosEmitidos: db.certificados.filter((c) => c.estado === 'EMITIDO').length,
  aprobados: db.matriculas.filter((m) => m.resultado === 'APROBADO').length,
  desaprobados: db.matriculas.filter((m) => m.resultado === 'DESAPROBADO').length,
  porCurso: db.cursos.map((c) => ({
    codigo: c.codigo,
    nombre: c.nombre,
    estado: c.estado,
    matriculas: db.matriculas.filter((m) => m.idCurso === c.idCurso).length,
    capacidad: c.capacidadMaxima,
  })),
}))

// ---- matrículas ----
ruta('POST', '/matriculas', ['ESTUDIANTE'], (ctx) => {
  const idCurso = num(ctx.body.idCurso)
  const c = cursoPorId(idCurso)
  if (c.estado !== 'PUBLICADO' && c.estado !== 'EN_CURSO') {
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'El curso no está abierto a matrícula')
  }
  const est = estudianteDe(yo(ctx).idUsuario)!
  exigirCursoHabilitado(est.idEstudiante, idCurso)
  const previa = db.matriculas.find(
    (m) => m.idEstudiante === est.idEstudiante && m.idCurso === idCurso,
  )
  if (previa?.estado === 'ACTIVA')
    throw new ErrorMock(409, 'DUPLICADO', 'Ya estás matriculado en este curso')
  if (previa?.estado === 'FINALIZADA')
    throw new ErrorMock(409, 'DUPLICADO', 'Ya llevaste este curso')
  validarPrerrequisitos(est.idEstudiante, idCurso)
  validarCupo(idCurso)
  generarAlMatricular(est.idEstudiante, idCurso)
  if (previa) {
    previa.estado = 'ACTIVA'
    return aMatricula(previa)
  }
  const m = {
    idMatricula: nuevoId(),
    idCurso,
    idEstudiante: est.idEstudiante,
    fechaMatricula: ahoraIso(),
    estado: 'ACTIVA' as const,
    notaFinal: null,
    resultado: 'PENDIENTE' as const,
    fechaFinalizacion: null,
  }
  db.matriculas.push(m)
  return aMatricula(m)
})
ruta('GET', '/mis-matriculas', ['ESTUDIANTE'], (ctx) => {
  const est = estudianteDe(yo(ctx).idUsuario)
  return db.matriculas.filter((m) => m.idEstudiante === est?.idEstudiante).map(aMatricula)
})
ruta('GET', '/matriculas', ['ADMIN'], ({ query }) => {
  const idCurso = query.get('idCurso')
  const estado = query.get('estado')
  return db.matriculas
    .filter((m) => !idCurso || m.idCurso === Number(idCurso))
    .filter((m) => !estado || m.estado === estado)
    .map(aMatricula)
})
ruta('PATCH', '/matriculas/:id/estado', ['ADMIN', 'ESTUDIANTE'], (ctx) => {
  const m = db.matriculas.find((x) => x.idMatricula === num(ctx.params.id))
  if (!m) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Matrícula no encontrada')
  const nuevo = ctx.body.estado
  const usr = yo(ctx)
  if (!usr.roles.includes('ADMIN')) {
    // El estudiante solo puede retirarse de su propia matrícula.
    const est = estudianteDe(usr.idUsuario)
    if (m.idEstudiante !== est?.idEstudiante || nuevo !== 'RETIRADA')
      throw new ErrorMock(403, 'SIN_PERMISO', 'No permitido')
  }
  if (!TRANSICIONES_MATRICULA[m.estado].includes(nuevo) || nuevo === 'FINALIZADA') {
    throw new ErrorMock(409, 'REGLA_NEGOCIO', `No se puede pasar de ${m.estado} a ${nuevo}`)
  }
  // Suspender o retirar a un alumno exige el código enviado al correo del admin.
  if (usr.roles.includes('ADMIN') && (nuevo === 'SUSPENDIDA' || nuevo === 'RETIRADA')) {
    consumirCodigo(usr.idUsuario, ctx.body.codigo)
  }
  if (nuevo === 'ACTIVA') validarCupo(m.idCurso) // reactivar vuelve a validar cupo
  m.estado = nuevo
  return aMatricula(m)
})
ruta('GET', '/cursos/:id/matriculas', ['DOCENTE', 'ADMIN'], (ctx) => {
  const id = num(ctx.params.id)
  if (!yo(ctx).roles.includes('ADMIN')) exigirDocenteDelCurso(yo(ctx).idUsuario, id)
  return db.matriculas.filter((m) => m.idCurso === id).map(aMatricula)
})
ruta('PATCH', '/matriculas/:id/finalizar', ['DOCENTE', 'ADMIN'], (ctx) => {
  const m = db.matriculas.find((x) => x.idMatricula === num(ctx.params.id))
  if (!m) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Matrícula no encontrada')
  if (!yo(ctx).roles.includes('ADMIN')) exigirDocenteDelCurso(yo(ctx).idUsuario, m.idCurso, true)
  if (m.estado !== 'ACTIVA' && m.estado !== 'FINALIZADA') {
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'Solo se finalizan matrículas activas')
  }
  const nota = Number(ctx.body.notaFinal)
  if (Number.isNaN(nota))
    throw new ErrorMock(
      409,
      'REGLA_NEGOCIO',
      'Para finalizar la matrícula se requiere la nota final',
    )
  // trg_matricula_resultado_*
  m.estado = 'FINALIZADA'
  m.notaFinal = nota
  m.resultado = nota >= cursoPorId(m.idCurso).notaAprobatoria ? 'APROBADO' : 'DESAPROBADO'
  m.fechaFinalizacion = ahoraIso()
  sincronizarCertificado(m)
  return aMatricula(m)
})

// ---- contenido y progreso ----
ruta('GET', '/cursos/:id/modulos', 'auth', (ctx) => {
  const id = num(ctx.params.id)
  exigirAccesoCurso(yo(ctx), id)
  return aModulos(id)
})
ruta('GET', '/cursos/:id/materiales', 'auth', (ctx) => {
  const id = num(ctx.params.id)
  exigirAccesoCurso(yo(ctx), id)
  return db.materiales.filter((x) => x.idCurso === id)
})
ruta('POST', '/cursos/:id/modulos', ['DOCENTE'], (ctx) => {
  const id = num(ctx.params.id)
  exigirDocenteDelCurso(yo(ctx).idUsuario, id)
  const orden = Math.max(0, ...db.modulos.filter((m) => m.idCurso === id).map((m) => m.orden)) + 1
  db.modulos.push({
    idModulo: nuevoId(),
    idCurso: id,
    titulo: ctx.body.titulo,
    descripcion: ctx.body.descripcion || null,
    orden,
  })
  return aModulos(id)
})
ruta('PATCH', '/modulos/:id', ['DOCENTE'], (ctx) => {
  const m = db.modulos.find((x) => x.idModulo === num(ctx.params.id))
  if (!m) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Módulo no encontrado')
  exigirDocenteDelCurso(yo(ctx).idUsuario, m.idCurso)
  m.titulo = ctx.body.titulo
  m.descripcion = ctx.body.descripcion || null
  return aModulos(m.idCurso)
})
ruta('DELETE', '/modulos/:id', ['DOCENTE'], (ctx) => {
  const m = db.modulos.find((x) => x.idModulo === num(ctx.params.id))
  if (!m) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Módulo no encontrado')
  exigirDocenteDelCurso(yo(ctx).idUsuario, m.idCurso)
  if (db.lecciones.some((l) => l.idModulo === m.idModulo)) {
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'Primero elimina o mueve las lecciones del módulo')
  }
  db.modulos = db.modulos.filter((x) => x !== m)
  db.modulos
    .filter((x) => x.idCurso === m.idCurso)
    .sort((a, b) => a.orden - b.orden)
    .forEach((x, i) => (x.orden = i + 1))
  return aModulos(m.idCurso)
})
/** Reordenar en una transacción: recibe la lista completa de ids en el nuevo orden. */
ruta('PATCH', '/cursos/:id/modulos/orden', ['DOCENTE'], (ctx) => {
  const id = num(ctx.params.id)
  exigirDocenteDelCurso(yo(ctx).idUsuario, id)
  ;(ctx.body.ids as number[]).forEach((idModulo, i) => {
    const m = db.modulos.find((x) => x.idModulo === idModulo && x.idCurso === id)
    if (m) m.orden = i + 1
  })
  return aModulos(id)
})
ruta('PATCH', '/modulos/:id/lecciones/orden', ['DOCENTE'], (ctx) => {
  const m = db.modulos.find((x) => x.idModulo === num(ctx.params.id))
  if (!m) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Módulo no encontrado')
  exigirDocenteDelCurso(yo(ctx).idUsuario, m.idCurso)
  ;(ctx.body.ids as number[]).forEach((idLeccion, i) => {
    const l = db.lecciones.find((x) => x.idLeccion === idLeccion && x.idModulo === m.idModulo)
    if (l) l.orden = i + 1
  })
  return aModulos(m.idCurso)
})
ruta('POST', '/modulos/:id/lecciones', ['DOCENTE'], (ctx) => {
  const m = db.modulos.find((x) => x.idModulo === num(ctx.params.id))
  if (!m) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Módulo no encontrado')
  exigirDocenteDelCurso(yo(ctx).idUsuario, m.idCurso)
  const orden =
    Math.max(0, ...db.lecciones.filter((l) => l.idModulo === m.idModulo).map((l) => l.orden)) + 1
  const b = ctx.body
  db.lecciones.push({
    idLeccion: nuevoId(),
    idModulo: m.idModulo,
    idCurso: m.idCurso,
    titulo: b.titulo,
    tipo: b.tipo,
    contenido: b.contenido || null,
    urlContenido: b.urlContenido || null,
    duracionMinutos: b.duracionMinutos ?? null,
    orden,
  })
  return aModulos(m.idCurso)
})
ruta('PATCH', '/lecciones/:id', ['DOCENTE'], (ctx) => {
  const l = db.lecciones.find((x) => x.idLeccion === num(ctx.params.id))
  if (!l) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Lección no encontrada')
  exigirDocenteDelCurso(yo(ctx).idUsuario, l.idCurso)
  const b = ctx.body
  Object.assign(l, {
    titulo: b.titulo,
    tipo: b.tipo,
    contenido: b.contenido || null,
    urlContenido: b.urlContenido || null,
    duracionMinutos: b.duracionMinutos ?? null,
  })
  return aModulos(l.idCurso)
})
ruta('POST', '/lecciones/:id/materiales', ['DOCENTE'], (ctx) => {
  const l = db.lecciones.find((x) => x.idLeccion === num(ctx.params.id))
  if (!l) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Lección no encontrada')
  exigirDocenteDelCurso(yo(ctx).idUsuario, l.idCurso)
  const mt = {
    idMaterial: nuevoId(),
    idCurso: l.idCurso,
    idLeccion: l.idLeccion,
    idSesion: null,
    titulo: ctx.body.titulo,
    url: ctx.body.url,
    tipoArchivo: ctx.body.tipoArchivo || null,
  }
  db.materiales.push(mt)
  return mt
})
ruta('DELETE', '/materiales/:id', ['DOCENTE'], (ctx) => {
  const mt = db.materiales.find((x) => x.idMaterial === num(ctx.params.id))
  if (!mt) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Material no encontrado')
  exigirDocenteDelCurso(yo(ctx).idUsuario, mt.idCurso)
  db.materiales = db.materiales.filter((x) => x !== mt)
  return { ok: true }
})
ruta('DELETE', '/lecciones/:id', ['DOCENTE'], (ctx) => {
  const l = db.lecciones.find((x) => x.idLeccion === num(ctx.params.id))
  if (!l) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Lección no encontrada')
  exigirDocenteDelCurso(yo(ctx).idUsuario, l.idCurso)
  db.lecciones = db.lecciones.filter((x) => x !== l)
  db.progreso = db.progreso.filter((p) => p.idLeccion !== l.idLeccion)
  db.lecciones
    .filter((x) => x.idModulo === l.idModulo)
    .sort((a, b) => a.orden - b.orden)
    .forEach((x, i) => (x.orden = i + 1))
  return aModulos(l.idCurso)
})
ruta('GET', '/matriculas/:id/progreso', ['ESTUDIANTE'], (ctx) => {
  const m = db.matriculas.find((x) => x.idMatricula === num(ctx.params.id))
  if (!m || m.idEstudiante !== estudianteDe(yo(ctx).idUsuario)?.idEstudiante)
    throw new ErrorMock(404, 'NO_ENCONTRADO', 'Matrícula no encontrada')
  exigirCursoHabilitado(m.idEstudiante, m.idCurso)
  return db.progreso
    .filter((p) => p.idMatricula === m.idMatricula && p.completada)
    .map((p) => p.idLeccion)
})
ruta('PUT', '/matriculas/:id/progreso/:idLeccion', ['ESTUDIANTE'], (ctx) => {
  const m = db.matriculas.find((x) => x.idMatricula === num(ctx.params.id))
  if (!m || m.idEstudiante !== estudianteDe(yo(ctx).idUsuario)?.idEstudiante)
    throw new ErrorMock(404, 'NO_ENCONTRADO', 'Matrícula no encontrada')
  exigirCursoHabilitado(m.idEstudiante, m.idCurso)
  if (m.estado !== 'ACTIVA') throw new ErrorMock(403, 'SIN_PERMISO', 'Tu matrícula no está activa')
  const idLeccion = num(ctx.params.idLeccion)
  const l = db.lecciones.find((x) => x.idLeccion === idLeccion)
  // trg_progreso_validar_*
  if (!l || l.idCurso !== m.idCurso)
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'La lección no pertenece al curso de la matrícula')
  const completada = !!ctx.body.completada
  let p = db.progreso.find((x) => x.idMatricula === m.idMatricula && x.idLeccion === idLeccion)
  if (!p) {
    p = { idMatricula: m.idMatricula, idLeccion, completada, fechaCompletado: null }
    db.progreso.push(p)
  }
  p.completada = completada
  p.fechaCompletado = completada ? ahoraIso() : null
  return { porcentajeAvance: porcentajeAvance(m.idMatricula, m.idCurso) }
})

// ---- sesiones ----
ruta('GET', '/cursos/:id/sesiones', 'auth', (ctx) => {
  const id = num(ctx.params.id)
  exigirAccesoCurso(yo(ctx), id)
  const esAlumno = !yo(ctx).roles.some((r) => r === 'DOCENTE' || r === 'ADMIN')
  return db.sesiones
    .filter((s) => s.idCurso === id)
    .sort((a, b) => a.fechaInicio.localeCompare(b.fechaInicio))
    .map((s) => aSesion(s, esAlumno))
})
ruta('GET', '/mis-sesiones', 'auth', (ctx) => {
  const usr = yo(ctx)
  let cursos: number[] = []
  const est = estudianteDe(usr.idUsuario)
  if (est)
    cursos = db.matriculas
      .filter(
        (m) =>
          m.idEstudiante === est.idEstudiante &&
          m.estado === 'ACTIVA' &&
          !cursoDeshabilitado(m.idEstudiante, m.idCurso),
      )
      .map((m) => m.idCurso)
  const doc = docenteDe(usr.idUsuario)
  if (doc)
    cursos.push(
      ...db.cursos
        .filter((c) => c.docentes.some((d) => d.idDocente === doc.idDocente))
        .map((c) => c.idCurso),
    )
  return db.sesiones
    .filter(
      (s) => cursos.includes(s.idCurso) && s.estado !== 'CANCELADA' && s.fechaFin >= ahoraIso(),
    )
    .sort((a, b) => a.fechaInicio.localeCompare(b.fechaInicio))
    .map((s) => ({ ...aSesion(s, !doc), curso: cursoPorId(s.idCurso).nombre }))
})
ruta('POST', '/cursos/:id/sesiones', ['DOCENTE'], (ctx) => {
  const id = num(ctx.params.id)
  const doc = exigirDocenteDelCurso(yo(ctx).idUsuario, id)
  const b = ctx.body
  if (b.fechaFin <= b.fechaInicio)
    throw new ErrorMock(422, 'RESTRICCION', 'La sesión termina antes de empezar')
  const s = {
    idSesion: nuevoId(),
    idCurso: id,
    idDocente: doc.idDocente,
    titulo: b.titulo,
    plataforma: b.plataforma,
    enlace: b.enlace,
    fechaInicio: b.fechaInicio,
    fechaFin: b.fechaFin,
    estado: 'PROGRAMADA' as const,
    urlGrabacion: null,
    grabacionVisible: false,
  }
  db.sesiones.push(s)
  return aSesion(s, false)
})
ruta('PATCH', '/sesiones/:id/estado', ['DOCENTE'], (ctx) => {
  const s = db.sesiones.find((x) => x.idSesion === num(ctx.params.id))
  if (!s) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Sesión no encontrada')
  exigirDocenteDelCurso(yo(ctx).idUsuario, s.idCurso)
  s.estado = ctx.body.estado
  if (s.estado === 'FINALIZADA') {
    // Quien no entró queda AUSENTE.
    db.matriculas
      .filter((m) => m.idCurso === s.idCurso && m.estado === 'ACTIVA')
      .forEach((m) => {
        if (
          !db.asistencias.some((a) => a.idSesion === s.idSesion && a.idMatricula === m.idMatricula)
        ) {
          db.asistencias.push({
            idSesion: s.idSesion,
            idMatricula: m.idMatricula,
            estado: 'AUSENTE',
          })
        }
      })
  }
  return aSesion(s, false)
})
ruta('PATCH', '/sesiones/:id/grabacion', ['DOCENTE'], (ctx) => {
  const s = db.sesiones.find((x) => x.idSesion === num(ctx.params.id))
  if (!s) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Sesión no encontrada')
  exigirDocenteDelCurso(yo(ctx).idUsuario, s.idCurso)
  if (ctx.body.grabacionVisible && !ctx.body.urlGrabacion) {
    throw new ErrorMock(422, 'RESTRICCION', 'No se puede marcar visible una grabación sin URL')
  }
  s.urlGrabacion = ctx.body.urlGrabacion || null
  s.grabacionVisible = !!ctx.body.grabacionVisible
  return aSesion(s, false)
})
ruta('GET', '/sesiones/:id/asistencias', ['DOCENTE'], (ctx): Asistencia[] => {
  const s = db.sesiones.find((x) => x.idSesion === num(ctx.params.id))
  if (!s) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Sesión no encontrada')
  exigirDocenteDelCurso(yo(ctx).idUsuario, s.idCurso)
  return db.matriculas
    .filter(
      (m) =>
        m.idCurso === s.idCurso &&
        (m.estado === 'ACTIVA' ||
          db.asistencias.some((a) => a.idSesion === s.idSesion && a.idMatricula === m.idMatricula)),
    )
    .map((m) => ({
      idMatricula: m.idMatricula,
      estudiante: nombreEstudiante(m.idEstudiante),
      estado:
        db.asistencias.find((a) => a.idSesion === s.idSesion && a.idMatricula === m.idMatricula)
          ?.estado ?? null,
    }))
})
ruta('PUT', '/sesiones/:id/asistencias', ['DOCENTE'], (ctx) => {
  const s = db.sesiones.find((x) => x.idSesion === num(ctx.params.id))
  if (!s) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Sesión no encontrada')
  exigirDocenteDelCurso(yo(ctx).idUsuario, s.idCurso)
  if (!puedePasarLista(s))
    throw new ErrorMock(
      409,
      'REGLA_NEGOCIO',
      s.estado === 'CANCELADA'
        ? 'La clase fue cancelada: no lleva asistencia'
        : 'Podrás pasar lista cuando empiece la clase',
    )
  const lista = (ctx.body as GuardarAsistenciasInput).asistencias
  for (const a of lista) {
    const m = db.matriculas.find((x) => x.idMatricula === a.idMatricula)
    if (!m || m.idCurso !== s.idCurso)
      throw new ErrorMock(422, 'REFERENCIA_INVALIDA', 'Matrícula de otro curso')
    if (
      m.estado !== 'ACTIVA' &&
      !db.asistencias.some((x) => x.idSesion === s.idSesion && x.idMatricula === a.idMatricula)
    )
      throw new ErrorMock(
        409,
        'REGLA_NEGOCIO',
        'Hay estudiantes sin matrícula activa. Actualiza la lista.',
      )
  }
  for (const a of lista) {
    const previa = db.asistencias.find(
      (x) => x.idSesion === s.idSesion && x.idMatricula === a.idMatricula,
    )
    if (previa) previa.estado = a.estado
    else db.asistencias.push({ idSesion: s.idSesion, idMatricula: a.idMatricula, estado: a.estado })
  }
  return { ok: true }
})
ruta('GET', '/cursos/:id/asistencias', ['DOCENTE'], (ctx): RegistroAsistencia => {
  const id = num(ctx.params.id)
  cursoPorId(id)
  exigirDocenteDelCurso(yo(ctx).idUsuario, id)
  const dictadas = db.sesiones
    .filter((s) => s.idCurso === id && puedePasarLista(s))
    .sort((a, b) => a.fechaInicio.localeCompare(b.fechaInicio))
  const marcas = db.asistencias.filter((a) => dictadas.some((s) => s.idSesion === a.idSesion))
  const mats = db.matriculas.filter((m) => m.idCurso === id)
  return {
    sesiones: dictadas.map((s) => ({
      idSesion: s.idSesion,
      titulo: s.titulo,
      fechaInicio: s.fechaInicio,
      fechaFin: s.fechaFin,
      estado: s.estado,
      sinMarcar:
        s.estado === 'FINALIZADA'
          ? 0
          : mats.filter(
              (m) =>
                m.estado === 'ACTIVA' &&
                !marcas.some((a) => a.idSesion === s.idSesion && a.idMatricula === m.idMatricula),
            ).length,
    })),
    estudiantes: mats
      .filter((m) => m.estado === 'ACTIVA' || marcas.some((a) => a.idMatricula === m.idMatricula))
      .map((m) => ({
        idMatricula: m.idMatricula,
        estudiante: nombreEstudiante(m.idEstudiante),
        estadoMatricula: m.estado,
        marcas: marcas
          .filter((a) => a.idMatricula === m.idMatricula)
          .map(({ idSesion, estado }) => ({ idSesion, estado })),
      }))
      .sort((a, b) => a.estudiante.localeCompare(b.estudiante, 'es')),
  }
})
ruta('GET', '/mis-asistencias/:idCurso', ['ESTUDIANTE'], (ctx) => {
  const m = matriculaActivaDe(yo(ctx).idUsuario, num(ctx.params.idCurso))
  return db.asistencias.filter((a) => a.idMatricula === m.idMatricula)
})

// ---- evaluaciones ----
ruta('GET', '/cursos/:id/evaluaciones', 'auth', (ctx) => {
  const id = num(ctx.params.id)
  exigirAccesoCurso(yo(ctx), id)
  const esAlumno = !yo(ctx).roles.some((r) => r === 'DOCENTE' || r === 'ADMIN')
  return db.evaluaciones
    .filter((e) => e.idCurso === id && (!esAlumno || e.estado !== 'BORRADOR'))
    .map((e) => aEvaluacion(e, esAlumno))
})
ruta('GET', '/evaluaciones/:id', 'auth', (ctx) => {
  const e = db.evaluaciones.find((x) => x.idEvaluacion === num(ctx.params.id))
  if (!e) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Evaluación no encontrada')
  exigirAccesoCurso(yo(ctx), e.idCurso)
  const esAlumno = !yo(ctx).roles.some((r) => r === 'DOCENTE' || r === 'ADMIN')
  if (esAlumno && e.estado === 'BORRADOR')
    throw new ErrorMock(404, 'NO_ENCONTRADO', 'Evaluación no encontrada')
  return aEvaluacion(e, esAlumno)
})
ruta('POST', '/cursos/:id/evaluaciones', ['DOCENTE'], (ctx) => {
  const id = num(ctx.params.id)
  exigirDocenteDelCurso(yo(ctx).idUsuario, id)
  const e = {
    ...ctx.body,
    idEvaluacion: nuevoId(),
    idCurso: id,
    estado: 'BORRADOR',
    preguntas: [],
    descripcion: ctx.body.descripcion || null,
    duracionMinutos: ctx.body.duracionMinutos ?? null,
  }
  db.evaluaciones.push(e)
  return aEvaluacion(e, false)
})
ruta('POST', '/evaluaciones/:id/preguntas', ['DOCENTE'], (ctx) => {
  const e = db.evaluaciones.find((x) => x.idEvaluacion === num(ctx.params.id))
  if (!e) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Evaluación no encontrada')
  exigirDocenteDelCurso(yo(ctx).idUsuario, e.idCurso)
  if (e.estado !== 'BORRADOR')
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'Solo se editan evaluaciones en borrador')
  const b = ctx.body
  e.preguntas.push({
    idPregunta: nuevoId(),
    enunciado: b.enunciado,
    tipo: b.tipo,
    puntaje: b.puntaje,
    orden: e.preguntas.length + 1,
    alternativas:
      b.tipo === 'ABIERTA'
        ? []
        : (b.alternativas as { texto: string; esCorrecta: boolean }[]).map((a, i) => ({
            idAlternativa: nuevoId(),
            texto: a.texto,
            esCorrecta: a.esCorrecta,
            orden: i + 1,
          })),
  })
  return aEvaluacion(e, false)
})
ruta('PATCH', '/preguntas/:id', ['DOCENTE'], (ctx) => {
  const idP = num(ctx.params.id)
  const e = db.evaluaciones.find((x) => x.preguntas.some((p) => p.idPregunta === idP))
  if (!e) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Pregunta no encontrada')
  exigirDocenteDelCurso(yo(ctx).idUsuario, e.idCurso)
  if (e.estado !== 'BORRADOR')
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'Solo se editan evaluaciones en borrador')
  const p = e.preguntas.find((x) => x.idPregunta === idP)!
  const b = ctx.body
  p.enunciado = b.enunciado
  p.tipo = b.tipo
  p.puntaje = b.puntaje
  p.alternativas =
    b.tipo === 'ABIERTA'
      ? []
      : (b.alternativas as { texto: string; esCorrecta: boolean }[]).map((a, i) => ({
          idAlternativa: nuevoId(),
          texto: a.texto,
          esCorrecta: a.esCorrecta,
          orden: i + 1,
        }))
  return aEvaluacion(e, false)
})
ruta('DELETE', '/preguntas/:id', ['DOCENTE'], (ctx) => {
  const idP = num(ctx.params.id)
  const e = db.evaluaciones.find((x) => x.preguntas.some((p) => p.idPregunta === idP))
  if (!e) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Pregunta no encontrada')
  exigirDocenteDelCurso(yo(ctx).idUsuario, e.idCurso)
  if (e.estado !== 'BORRADOR')
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'Solo se editan evaluaciones en borrador')
  e.preguntas = e.preguntas.filter((p) => p.idPregunta !== idP)
  e.preguntas.forEach((p, i) => (p.orden = i + 1))
  return aEvaluacion(e, false)
})
ruta('POST', '/evaluaciones/:id/publicar', ['DOCENTE'], (ctx) => {
  const e = db.evaluaciones.find((x) => x.idEvaluacion === num(ctx.params.id))
  if (!e) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Evaluación no encontrada')
  exigirDocenteDelCurso(yo(ctx).idUsuario, e.idCurso)
  const error = validarPuntajes(e)
  if (error) throw new ErrorMock(409, 'REGLA_NEGOCIO', error)
  e.estado = 'PUBLICADA'
  return aEvaluacion(e, false)
})
ruta('POST', '/evaluaciones/:id/cerrar', ['DOCENTE'], (ctx) => {
  const e = db.evaluaciones.find((x) => x.idEvaluacion === num(ctx.params.id))
  if (!e) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Evaluación no encontrada')
  exigirDocenteDelCurso(yo(ctx).idUsuario, e.idCurso)
  e.estado = 'CERRADA'
  return aEvaluacion(e, false)
})

// ---- intentos ----
ruta('GET', '/evaluaciones/:id/mis-intentos', ['ESTUDIANTE'], (ctx) => {
  const e = db.evaluaciones.find((x) => x.idEvaluacion === num(ctx.params.id))
  if (!e) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Evaluación no encontrada')
  const m = matriculaActivaDe(yo(ctx).idUsuario, e.idCurso)
  return db.intentos
    .filter((i) => i.idEvaluacion === e.idEvaluacion && i.idMatricula === m.idMatricula)
    .map(aIntento)
})
ruta('GET', '/mis-intentos', ['ESTUDIANTE'], (ctx) => {
  const est = estudianteDe(yo(ctx).idUsuario)
  const mats = db.matriculas
    .filter((m) => m.idEstudiante === est?.idEstudiante)
    .map((m) => m.idMatricula)
  return db.intentos
    .filter((i) => mats.includes(i.idMatricula))
    .map((i) => {
      const e = db.evaluaciones.find((x) => x.idEvaluacion === i.idEvaluacion)!
      return {
        ...aIntento(i),
        evaluacion: e.titulo,
        curso: cursoPorId(e.idCurso).nombre,
        puntajeMaximo: e.puntajeMaximo,
        notaMinima: e.notaMinima,
      }
    })
})
/** CALL sp_registrar_intento */
ruta('POST', '/evaluaciones/:id/intentos', ['ESTUDIANTE'], (ctx) => {
  const e = db.evaluaciones.find((x) => x.idEvaluacion === num(ctx.params.id))
  if (!e) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Evaluación no encontrada')
  const m = matriculaActivaDe(yo(ctx).idUsuario, e.idCurso)
  if (m.estado !== 'ACTIVA')
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'La matrícula no está activa')
  if (e.estado !== 'PUBLICADA')
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'La evaluación no está publicada')
  const ahora = ahoraIso()
  if (ahora < e.fechaInicio || ahora > e.fechaFin)
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'La evaluación está fuera de horario')
  const previos = db.intentos.filter(
    (i) => i.idEvaluacion === e.idEvaluacion && i.idMatricula === m.idMatricula,
  )
  const enCurso = previos.find((i) => i.estado === 'EN_CURSO')
  if (enCurso) return aIntento(enCurso)
  if (previos.filter((i) => i.estado !== 'ANULADO').length >= e.intentosPermitidos) {
    throw new ErrorMock(409, 'INTENTOS_AGOTADOS', 'Ya usaste todos tus intentos')
  }
  const i: IntentoDb = {
    idIntento: nuevoId(),
    idEvaluacion: e.idEvaluacion,
    idMatricula: m.idMatricula,
    numeroIntento: previos.length + 1,
    fechaInicio: ahora,
    fechaEntrega: null,
    puntajeObtenido: null,
    estado: 'EN_CURSO',
    respuestas: [],
  }
  db.intentos.push(i)
  return aIntento(i)
})
ruta('GET', '/intentos/:id/respuestas', ['ESTUDIANTE'], (ctx) => {
  const i = intentoPropio(ctx)
  return i.respuestas.map((r) => ({
    idPregunta: r.idPregunta,
    idsAlternativas: r.idsAlternativas,
    textoRespuesta: r.textoRespuesta,
  }))
})
ruta('PUT', '/intentos/:id/respuestas/:idPregunta', ['ESTUDIANTE'], (ctx) => {
  const i = intentoPropio(ctx)
  if (i.estado !== 'EN_CURSO')
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'El intento ya fue entregado')
  const idPregunta = num(ctx.params.idPregunta)
  let r = i.respuestas.find((x) => x.idPregunta === idPregunta)
  if (!r) {
    r = {
      idRespuesta: nuevoId(),
      idPregunta,
      idsAlternativas: [],
      textoRespuesta: null,
      puntaje: null,
      observacion: null,
    }
    i.respuestas.push(r)
  }
  r.idsAlternativas = ctx.body.idsAlternativas ?? []
  r.textoRespuesta = ctx.body.textoRespuesta ?? null
  return { ok: true }
})
ruta('POST', '/intentos/:id/entregar', ['ESTUDIANTE'], (ctx) => {
  const i = intentoPropio(ctx)
  if (i.estado !== 'EN_CURSO')
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'El intento ya fue entregado')
  i.estado = 'ENTREGADO'
  i.fechaEntrega = ahoraIso()
  autocalificar(i)
  return aIntento(i)
})
function intentoPropio(ctx: Ctx) {
  const i = db.intentos.find((x) => x.idIntento === num(ctx.params.id))
  const m = i && db.matriculas.find((x) => x.idMatricula === i.idMatricula)
  if (!i || !m || m.idEstudiante !== estudianteDe(yo(ctx).idUsuario)?.idEstudiante) {
    throw new ErrorMock(404, 'NO_ENCONTRADO', 'Intento no encontrado')
  }
  return i
}
ruta('GET', '/por-calificar', ['DOCENTE'], (ctx): RespuestaPorCalificar[] => {
  const doc = docenteDe(yo(ctx).idUsuario)
  const cursos = db.cursos
    .filter((c) => c.docentes.some((d) => d.idDocente === doc?.idDocente))
    .map((c) => c.idCurso)
  const salida: RespuestaPorCalificar[] = []
  for (const i of db.intentos.filter((x) => x.estado === 'ENTREGADO')) {
    const e = db.evaluaciones.find((x) => x.idEvaluacion === i.idEvaluacion)!
    if (!cursos.includes(e.idCurso)) continue
    for (const r of i.respuestas.filter((x) => x.puntaje === null)) {
      const p = e.preguntas.find((x) => x.idPregunta === r.idPregunta)!
      salida.push({
        idRespuesta: r.idRespuesta,
        idIntento: i.idIntento,
        estudiante: aIntento(i).estudiante,
        evaluacion: e.titulo,
        curso: cursoPorId(e.idCurso).nombre,
        enunciado: p.enunciado,
        puntajeMaximo: p.puntaje,
        textoRespuesta: r.textoRespuesta ?? '',
        fechaEntrega: i.fechaEntrega ?? i.fechaInicio,
      })
    }
  }
  return salida
})
/**
 * Agenda del mes para el calendario: clases y evaluaciones de los cursos del usuario
 * (matrículas activas del estudiante o cursos asignados al docente) que se cruzan con [desde, hasta].
 */
ruta('GET', '/mi-agenda', ['ESTUDIANTE', 'DOCENTE'], (ctx): EventoAgenda[] => {
  const usr = yo(ctx)
  const desde = ctx.query.get('desde') ?? '0000'
  const hasta = ctx.query.get('hasta') ?? '9999'
  const doc = usr.roles.includes('DOCENTE') ? docenteDe(usr.idUsuario) : undefined
  const est = !doc ? estudianteDe(usr.idUsuario) : undefined
  const matriculas = est
    ? db.matriculas.filter(
        (m) =>
          m.idEstudiante === est.idEstudiante &&
          m.estado === 'ACTIVA' &&
          !cursoDeshabilitado(m.idEstudiante, m.idCurso),
      )
    : []
  const cursos = doc
    ? db.cursos
        .filter((c) => c.docentes.some((d) => d.idDocente === doc.idDocente))
        .map((c) => c.idCurso)
    : matriculas.map((m) => m.idCurso)
  const cruza = (ini: string, fin: string) => ini.slice(0, 10) <= hasta && fin.slice(0, 10) >= desde
  const ahora = ahoraIso()
  const eventos: EventoAgenda[] = []

  for (const s of db.sesiones) {
    if (
      !cursos.includes(s.idCurso) ||
      s.estado === 'CANCELADA' ||
      !cruza(s.fechaInicio, s.fechaFin)
    )
      continue
    const c = cursoPorId(s.idCurso)
    eventos.push({
      tipo: 'CLASE',
      id: s.idSesion,
      idCurso: c.idCurso,
      codigoCurso: c.codigo,
      curso: c.nombre,
      titulo: s.titulo,
      inicio: s.fechaInicio,
      fin: s.fechaFin,
      estado: s.estado,
      enlace: s.enlace,
      urlGrabacion: !doc && !s.grabacionVisible ? null : s.urlGrabacion,
    })
  }
  for (const e of db.evaluaciones) {
    if (!cursos.includes(e.idCurso) || !cruza(e.fechaInicio, e.fechaFin)) continue
    if (!doc && e.estado === 'BORRADOR') continue
    const c = cursoPorId(e.idCurso)
    const m = matriculas.find((x) => x.idCurso === e.idCurso)
    const usados = m
      ? db.intentos.filter(
          (i) =>
            i.idEvaluacion === e.idEvaluacion &&
            i.idMatricula === m.idMatricula &&
            i.estado !== 'ANULADO',
        )
      : []
    const enCurso = usados.some((i) => i.estado === 'EN_CURSO')
    eventos.push({
      tipo: 'EVALUACION',
      id: e.idEvaluacion,
      idCurso: c.idCurso,
      codigoCurso: c.codigo,
      curso: c.nombre,
      titulo: e.titulo,
      inicio: e.fechaInicio,
      fin: e.fechaFin,
      tipoEvaluacion: e.tipo,
      estado: e.estado,
      duracionMinutos: e.duracionMinutos,
      intentosPermitidos: e.intentosPermitidos,
      intentosUsados: m ? usados.length : null,
      fechaEntrega:
        usados
          .flatMap((i) => i.fechaEntrega ?? [])
          .sort()
          .at(-1) ?? null,
      disponible:
        !!m &&
        e.estado === 'PUBLICADA' &&
        ahora >= e.fechaInicio &&
        ahora <= e.fechaFin &&
        (enCurso || usados.length < e.intentosPermitidos),
      porCalificar: doc
        ? db.intentos
            .filter((i) => i.idEvaluacion === e.idEvaluacion && i.estado === 'ENTREGADO')
            .reduce((n, i) => n + i.respuestas.filter((r) => r.puntaje === null).length, 0)
        : null,
    })
  }
  return eventos.sort((a, b) => a.inicio.localeCompare(b.inicio))
})
ruta('PATCH', '/respuestas/:id/calificacion', ['DOCENTE'], (ctx) => {
  const idR = num(ctx.params.id)
  const i = db.intentos.find((x) => x.respuestas.some((r) => r.idRespuesta === idR))
  if (!i) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Respuesta no encontrada')
  const e = db.evaluaciones.find((x) => x.idEvaluacion === i.idEvaluacion)!
  exigirDocenteDelCurso(yo(ctx).idUsuario, e.idCurso)
  const r = i.respuestas.find((x) => x.idRespuesta === idR)!
  const p = e.preguntas.find((x) => x.idPregunta === r.idPregunta)!
  const puntaje = Number(ctx.body.puntaje)
  if (puntaje < 0 || puntaje > p.puntaje)
    throw new ErrorMock(422, 'VALIDACION', `El puntaje va de 0 a ${p.puntaje}`)
  r.puntaje = puntaje
  r.observacion = ctx.body.observacion || null
  recalcularIntento(i)
  return aIntento(i)
})

// ---- certificados ----
ruta('GET', '/mis-certificados', ['ESTUDIANTE'], (ctx) => {
  const est = estudianteDe(yo(ctx).idUsuario)
  const mats = db.matriculas
    .filter((m) => m.idEstudiante === est?.idEstudiante)
    .map((m) => m.idMatricula)
  return db.certificados.filter((c) => mats.includes(c.idMatricula)).map(aCertificado)
})
ruta('GET', '/certificados', ['ADMIN'], () => db.certificados.map(aCertificado))
ruta('POST', '/certificados/:id/anular', ['ADMIN'], ({ params }) => {
  const c = db.certificados.find((x) => x.idCertificado === num(params.id))
  if (!c) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Certificado no encontrado')
  c.estado = 'ANULADO'
  return aCertificado(c)
})
ruta('POST', '/matriculas/:id/certificado', ['ADMIN'], ({ params }) => {
  const m = db.matriculas.find((x) => x.idMatricula === num(params.id))
  if (!m) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Matrícula no encontrada')
  if (m.resultado !== 'APROBADO')
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'Solo se emite certificado a matrículas aprobadas')
  const est = db.estudiantes.find((e) => e.idEstudiante === m.idEstudiante)!
  const usr = db.usuarios.find((x) => x.idUsuario === est.idUsuario)!
  if (!usr.numeroDocumento)
    throw new ErrorMock(
      409,
      'REGLA_NEGOCIO',
      'El alumno debe registrar su documento antes de emitir el certificado',
    )
  if (db.certificados.some((c) => c.idMatricula === m.idMatricula && c.estado === 'EMITIDO')) {
    throw new ErrorMock(409, 'DUPLICADO', 'La matrícula ya tiene un certificado emitido')
  }
  sincronizarCertificado(m)
  return aCertificado(
    db.certificados.find((c) => c.idMatricula === m.idMatricula && c.estado === 'EMITIDO')!,
  )
})
ruta('GET', '/certificados/validar/:codigo', undefined, ({ params }) => {
  const c = db.certificados.find(
    (x) =>
      x.codigoValidacion.toUpperCase() === decodeURIComponent(params.codigo ?? '').toUpperCase(),
  )
  if (!c) throw new ErrorMock(404, 'NO_ENCONTRADO', 'No existe un certificado con ese código')
  return aCertificado(c)
})

// ---- anuncios ----
ruta('GET', '/cursos/:id/anuncios', 'auth', (ctx) => {
  const id = num(ctx.params.id)
  exigirAccesoCurso(yo(ctx), id)
  const ahora = ahoraIso()
  return db.anuncios
    .filter((a) => a.idCurso === id && (!a.fechaExpiracion || a.fechaExpiracion > ahora))
    .sort((a, b) => b.fechaPublicacion.localeCompare(a.fechaPublicacion))
    .map(aAnuncio)
})
ruta('POST', '/cursos/:id/anuncios', ['DOCENTE', 'ADMIN'], (ctx) => {
  const id = num(ctx.params.id)
  if (!yo(ctx).roles.includes('ADMIN')) exigirDocenteDelCurso(yo(ctx).idUsuario, id)
  const a = {
    idAnuncio: nuevoId(),
    idCurso: id,
    idUsuario: yo(ctx).idUsuario,
    titulo: ctx.body.titulo,
    contenido: ctx.body.contenido,
    fechaPublicacion: ahoraIso(),
    fechaExpiracion: ctx.body.fechaExpiracion || null,
    imagenUrl: ctx.body.imagenUrl || null,
  }
  db.anuncios.push(a)
  return aAnuncio(a)
})

// ---- pagos de programas y cursos ----
const nombreConcepto = ({ tipo, id }: ConceptoPago) =>
  (tipo === 'CURSO'
    ? db.cursos.find((c) => c.idCurso === id)
    : db.programas.find((p) => p.idPrograma === id)
  )?.nombre
const columnasConcepto = ({ tipo, id }: ConceptoPago) => ({
  idPrograma: tipo === 'PROGRAMA' ? id : null,
  idCurso: tipo === 'CURSO' ? id : null,
})
const pagaVigente = (idEstudiante: number, concepto: ConceptoPago) =>
  db.cronogramas.some(
    (c) =>
      c.idEstudiante === idEstudiante &&
      c.estado === 'VIGENTE' &&
      mismoConcepto(conceptoDe(c), concepto),
  )
function aCronograma(c: Db['cronogramas'][number]): Cronograma {
  const concepto = conceptoDe(c)
  return armarCronograma(
    {
      idCronograma: c.idCronograma,
      concepto: { ...concepto, nombre: nombreConcepto(concepto) ?? '—' },
      idEstudiante: c.idEstudiante,
      estudiante: nombreEstudiante(c.idEstudiante),
      estado: c.estado,
      cursosDeshabilitados: c.cursosDeshabilitados ?? false,
      fechaCreacion: c.fechaCreacion,
    },
    db.cuotas
      .filter((q) => q.idCronograma === c.idCronograma)
      .map(({ idCronograma: _c, ...q }) => ({
        ...q,
        pagos: db.pagos
          .filter((p) => p.idCuota === q.idCuota)
          .map(
            ({ comprobanteUrl, registradoPor: _r, revisadoPor: _v, fechaRevision: _f, ...p }) => ({
              ...p,
              tieneComprobante: !!comprobanteUrl,
            }),
          ),
      })),
  )
}
function cuotaVigente(idCuota: number) {
  const cuota = db.cuotas.find((x) => x.idCuota === idCuota)
  if (!cuota) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Cuota no encontrada')
  const cronograma = db.cronogramas.find((x) => x.idCronograma === cuota.idCronograma)!
  if (cronograma.estado === 'ANULADO')
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'El cronograma está anulado')
  const activo = db.pagos.find((p) => p.idCuota === idCuota && p.estado !== 'RECHAZADO')
  return { cuota, cronograma, activo }
}
function crearCronograma(
  concepto: ConceptoPago,
  plan: PlanPagoFormInput,
  idEstudiante: number,
  primerVencimiento: string,
) {
  const idCronograma = nuevoId()
  db.cronogramas.push({
    idCronograma,
    ...columnasConcepto(concepto),
    idEstudiante,
    estado: 'VIGENTE',
    cursosDeshabilitados: false,
    fechaCreacion: ahoraIso(),
  })
  for (const c of planificarCuotas(plan, primerVencimiento))
    db.cuotas.push({ idCuota: nuevoId(), idCronograma, ...c })
}
const planesPago = () =>
  db.planesPago.map(({ idPrograma, idCurso, ...plan }) => ({
    ...conceptoDe({ idPrograma, idCurso }),
    ...plan,
  }))
const cobroAlMatricular = (idEstudiante: number, idCurso: number) =>
  planAlMatricular(
    { idCurso, idPrograma: cursoPorId(idCurso).idPrograma ?? null },
    planesPago(),
    db.cronogramas
      .filter((c) => c.idEstudiante === idEstudiante && c.estado === 'VIGENTE')
      .map(conceptoDe),
  )
/** El cronograma se genera solo al matricular, con el primer pago hoy. Devuelve si creó uno. */
function generarAlMatricular(idEstudiante: number, idCurso: number) {
  const plan = cobroAlMatricular(idEstudiante, idCurso)
  if (plan) crearCronograma(plan, plan, idEstudiante, hoyEnLima())
  return !!plan
}
ruta('GET', '/cursos/:id/cobro', ['ESTUDIANTE'], (ctx) => {
  const plan = cobroAlMatricular(estudianteDe(yo(ctx).idUsuario)!.idEstudiante, num(ctx.params.id))
  return { plan: plan ? { ...plan, nombre: nombreConcepto(plan) } : null }
})
ruta('GET', '/admin/planes-pago', ['ADMIN'], planesPago)
for (const [base, tipo] of [
  ['programas', 'PROGRAMA'],
  ['cursos', 'CURSO'],
] as const) {
  const esCurso = tipo === 'CURSO'
  ruta('PUT', `/${base}/:id/plan-pago`, ['ADMIN'], ({ params, body }) => {
    const concepto = { tipo, id: num(params.id) }
    if (!nombreConcepto(concepto))
      throw new ErrorMock(
        404,
        'NO_ENCONTRADO',
        esCurso ? 'Curso no encontrado' : 'Programa no encontrado',
      )
    const plan = {
      montoMatricula: body.montoMatricula,
      precio: body.precio,
      numeroCuotas: body.numeroCuotas,
      frecuencia: body.frecuencia,
    }
    db.planesPago = [
      ...db.planesPago.filter((p) => !mismoConcepto(conceptoDe(p), concepto)),
      { ...columnasConcepto(concepto), ...plan },
    ]
    return { ...concepto, ...plan }
  })
  ruta('POST', `/${base}/:id/cronogramas`, ['ADMIN'], ({ params, body }) => {
    const concepto = { tipo, id: num(params.id) }
    const plan = db.planesPago.find((p) => mismoConcepto(conceptoDe(p), concepto))
    if (!plan)
      throw new ErrorMock(
        409,
        'REGLA_NEGOCIO',
        `Primero define el plan de pagos del ${esCurso ? 'curso' : 'programa'}`,
      )
    const curso = esCurso ? cursoPorId(concepto.id) : null
    if (curso?.estado === 'CANCELADO')
      throw new ErrorMock(409, 'REGLA_NEGOCIO', 'El curso está cancelado')
    return [...new Set(body.idsEstudiantes as number[])].map((idEstudiante) => {
      const estudiante = nombreEstudiante(idEstudiante)
      const falla = !db.estudiantes.some((e) => e.idEstudiante === idEstudiante)
        ? 'Estudiante no encontrado'
        : pagaVigente(idEstudiante, concepto)
          ? `Ya tiene un cronograma vigente en este ${esCurso ? 'curso' : 'programa'}`
          : curso?.idPrograma &&
              pagaVigente(idEstudiante, { tipo: 'PROGRAMA', id: curso.idPrograma })
            ? 'Ya paga el programa que incluye este curso'
            : null
      if (falla) return { idEstudiante, estudiante, ok: false, mensaje: falla }
      crearCronograma(concepto, plan, idEstudiante, body.primerVencimiento)
      return { idEstudiante, estudiante, ok: true, mensaje: 'Cronograma generado' }
    })
  })
}
ruta('GET', '/cronogramas', ['ADMIN'], () =>
  [...db.cronogramas].sort((a, b) => b.idCronograma - a.idCronograma).map(aCronograma),
)
ruta('GET', '/mis-cronogramas', ['ESTUDIANTE'], (ctx) => {
  const est = estudianteDe(yo(ctx).idUsuario)
  return db.cronogramas
    .filter((c) => c.idEstudiante === est?.idEstudiante)
    .sort((a, b) => b.idCronograma - a.idCronograma)
    .map(aCronograma)
})
ruta('POST', '/cronogramas/:id/anular', ['ADMIN'], ({ params }) => {
  const c = db.cronogramas.find((x) => x.idCronograma === num(params.id))
  if (!c) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Cronograma no encontrado')
  if (c.estado === 'ANULADO')
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'El cronograma ya está anulado')
  if (aCronograma(c).cuotas.some((q) => q.estado === 'EN_REVISION'))
    throw new ErrorMock(
      409,
      'REGLA_NEGOCIO',
      'Primero revisa los pagos por verificar del cronograma',
    )
  c.estado = 'ANULADO'
  return aCronograma(c)
})
ruta('PATCH', '/cronogramas/:id/acceso', ['ADMIN'], ({ params, body }) => {
  const c = db.cronogramas.find((x) => x.idCronograma === num(params.id))
  if (!c) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Cronograma no encontrado')
  if (c.estado === 'ANULADO')
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'El cronograma está anulado')
  c.cursosDeshabilitados = body.cursosDeshabilitados
  return aCronograma(c)
})
ruta('PATCH', '/cuotas/:id', ['ADMIN'], ({ params, body }) => {
  const { cuota, cronograma, activo } = cuotaVigente(num(params.id))
  if (activo) throw new ErrorMock(409, 'REGLA_NEGOCIO', 'La cuota ya tiene un pago registrado')
  cuota.fechaVencimiento = body.fechaVencimiento
  return aCronograma(cronograma)
})
ruta('POST', '/cuotas/:id/pagos', ['ADMIN', 'ESTUDIANTE'], (ctx) => {
  const { cuota, cronograma, activo } = cuotaVigente(num(ctx.params.id))
  const usr = yo(ctx)
  const esAdmin = usr.roles.includes('ADMIN')
  if (!esAdmin && cronograma.idEstudiante !== estudianteDe(usr.idUsuario)?.idEstudiante)
    throw new ErrorMock(404, 'NO_ENCONTRADO', 'Cuota no encontrada')
  if (activo)
    throw new ErrorMock(
      409,
      'REGLA_NEGOCIO',
      activo.estado === 'VERIFICADO'
        ? 'La cuota ya está pagada'
        : 'La cuota ya tiene un pago por verificar',
    )
  const { medio, fechaPago, comprobanteUrl } = ctx.body
  const numeroOperacion = ctx.body.numeroOperacion || null
  if (
    numeroOperacion &&
    exigeOperacion(medio) &&
    db.pagos.some(
      (p) => p.medio === medio && p.numeroOperacion === numeroOperacion && p.estado !== 'RECHAZADO',
    )
  )
    throw new ErrorMock(409, 'DUPLICADO', 'Ese número de operación ya se usó en otro pago')
  db.pagos.push({
    idPago: nuevoId(),
    idCuota: cuota.idCuota,
    monto: cuota.monto,
    medio,
    numeroOperacion,
    fechaPago,
    comprobanteUrl: comprobanteUrl ?? null,
    estado: esAdmin ? 'VERIFICADO' : 'POR_VERIFICAR',
    observacion: null,
    registradoPor: usr.idUsuario,
    fechaRegistro: ahoraIso(),
    revisadoPor: esAdmin ? usr.idUsuario : null,
    fechaRevision: esAdmin ? ahoraIso() : null,
  })
  return aCronograma(cronograma)
})
ruta('POST', '/pagos/:id/revisar', ['ADMIN'], (ctx) => {
  const p = db.pagos.find((x) => x.idPago === num(ctx.params.id))
  if (!p) throw new ErrorMock(404, 'NO_ENCONTRADO', 'Pago no encontrado')
  const { cronograma } = cuotaVigente(p.idCuota)
  if (p.estado === 'RECHAZADO')
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'El pago ya fue rechazado')
  if (p.estado === 'VERIFICADO' && ctx.body.aprobado)
    throw new ErrorMock(409, 'REGLA_NEGOCIO', 'El pago ya fue verificado')
  p.estado = ctx.body.aprobado ? 'VERIFICADO' : 'RECHAZADO'
  p.observacion = ctx.body.observacion || null
  p.revisadoPor = yo(ctx).idUsuario
  p.fechaRevision = ahoraIso()
  return aCronograma(cronograma)
})
ruta('GET', '/pagos/:id/comprobante', ['ADMIN', 'ESTUDIANTE'], (ctx) => {
  const p = db.pagos.find((x) => x.idPago === num(ctx.params.id))
  const cuota = db.cuotas.find((x) => x.idCuota === p?.idCuota)
  const c = db.cronogramas.find((x) => x.idCronograma === cuota?.idCronograma)
  const propio =
    yo(ctx).roles.includes('ADMIN') ||
    estudianteDe(yo(ctx).idUsuario)?.idEstudiante === c?.idEstudiante
  if (!p?.comprobanteUrl || !propio)
    throw new ErrorMock(404, 'NO_ENCONTRADO', 'El pago no tiene comprobante')
  return { url: p.comprobanteUrl }
})

// ---- docente ----
ruta('GET', '/mis-cursos-docente', ['DOCENTE'], (ctx) => {
  const doc = docenteDe(yo(ctx).idUsuario)
  return db.cursos.filter((c) => c.docentes.some((d) => d.idDocente === doc?.idDocente)).map(aCurso)
})

// ---------- Punto de entrada ----------

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function manejarPeticionMock<T>(
  metodo: string,
  rutaCompleta: string,
  cuerpo: unknown,
  token: string | null,
): Promise<T> {
  await esperar(120 + Math.random() * 180)
  const [path = '', qs = ''] = rutaCompleta.split('?')
  const query = new URLSearchParams(qs)

  let usuario: Usuario | null = null
  if (token?.startsWith('mock.')) {
    const idU = Number(token.slice(5))
    const usr = db.usuarios.find((x) => x.idUsuario === idU && x.estado === 'ACTIVO')
    if (usr) usuario = usuarioPublico(usr.idUsuario)
  }

  for (const r of rutas) {
    if (r.metodo !== metodo) continue
    const match = r.patron.exec(path)
    if (!match) continue
    const params: Record<string, string> = {}
    r.claves.forEach((k, i) => (params[k] = match[i + 1]!))
    try {
      if (r.roles && !usuario)
        throw new ErrorMock(401, 'NO_AUTENTICADO', 'Inicia sesión para continuar')
      if (Array.isArray(r.roles) && !r.roles.some((rol) => usuario!.roles.includes(rol))) {
        throw new ErrorMock(403, 'SIN_PERMISO', 'No tienes permiso para esta acción')
      }
      const res = r.handler({ params, query, body: structuredClone(cuerpo ?? {}), usuario })
      guardar()
      return structuredClone(res) as T
    } catch (e) {
      if (e instanceof ErrorMock) throw new ApiError(e.status, e.codigo, e.message, e.detalles)
      throw e
    }
  }
  throw new ApiError(
    404,
    'NO_ENCONTRADO',
    `Ruta no encontrada en el API simulado: ${metodo} ${path}`,
  )
}
