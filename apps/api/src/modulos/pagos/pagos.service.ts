import { Inject, Injectable } from '@nestjs/common'
import {
  armarCronograma,
  conceptoDe,
  exigeOperacion,
  hoyEnLima,
  planAlMatricular,
  planificarCuotas,
  type CobroMatricula,
  type ConceptoPago,
  type Cronograma,
  type GenerarCronogramasInput,
  type PlanPago,
  type PlanPagoFormInput,
  type RegistrarPagoInput,
  type RevisarPagoInput,
} from '@escuela/shared'
import { and, desc, eq, inArray, ne, sql, type SQL } from 'drizzle-orm'
import type { UsuarioToken } from '../../common/decoradores'
import { duplicado, noEncontrado, reglaNegocio } from '../../common/errores'
import { iso } from '../../common/fechas'
import { DB, type Db, type Tx } from '../../database/conexion'
import {
  cronogramasPago,
  cuotas,
  cursos,
  estudiantes,
  pagos,
  planesPago,
  programas,
} from '../../database/schema'
import { NucleoService } from '../../nucleo/nucleo.service'

/** Columnas de planes_pago y cronogramas_pago que identifican lo que se cobra. */
const columnas = ({ tipo, id }: ConceptoPago) =>
  tipo === 'CURSO' ? { idCurso: id } : { idPrograma: id }

const planDe = ({ tipo, id }: ConceptoPago) =>
  eq(tipo === 'CURSO' ? planesPago.idCurso : planesPago.idPrograma, id)

/**
 * Plan de pagos por programa o por curso, cronograma de cada estudiante y verificación de pagos.
 * Todo cambio sobre un cronograma lo bloquea primero (SELECT … FOR UPDATE), así dos
 * pagos o revisiones simultáneas de la misma cuota no se pisan.
 */
@Injectable()
export class PagosService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly nucleo: NucleoService,
  ) {}

  // ---------- Planes ----------

  async planes(db: Db | Tx = this.db): Promise<PlanPago[]> {
    const filas = await db.select().from(planesPago).orderBy(planesPago.idPlan)
    return filas.map(({ idPlan: _p, idPrograma, idCurso, ...plan }) => ({
      ...conceptoDe({ idPrograma, idCurso }),
      ...plan,
    }))
  }

  async guardarPlan(concepto: ConceptoPago, d: PlanPagoFormInput): Promise<PlanPago> {
    const [existe] =
      concepto.tipo === 'CURSO'
        ? await this.db
            .select({ id: cursos.idCurso })
            .from(cursos)
            .where(eq(cursos.idCurso, concepto.id))
        : await this.db
            .select({ id: programas.idPrograma })
            .from(programas)
            .where(eq(programas.idPrograma, concepto.id))
    if (!existe) {
      throw noEncontrado(
        concepto.tipo === 'CURSO' ? 'Curso no encontrado' : 'Programa no encontrado',
      )
    }
    await this.db
      .insert(planesPago)
      .values({ ...columnas(concepto), ...d })
      .onDuplicateKeyUpdate({ set: d })
    return { ...concepto, ...d }
  }

  // ---------- Cronogramas ----------

  /** Lo usa el administrador con quienes ya estaban matriculados; los demás lo reciben solos. */
  async generar(concepto: ConceptoPago, d: GenerarCronogramasInput) {
    const esCurso = concepto.tipo === 'CURSO'
    const nombres = await this.nucleo.nombresEstudiantes(d.idsEstudiantes)
    return this.db.transaction(async (tx) => {
      await this.bloquearEstudiantes(tx, [...nombres.keys()])
      const [plan] = await tx.select().from(planesPago).where(planDe(concepto))
      if (!plan) {
        throw reglaNegocio(`Primero define el plan de pagos del ${esCurso ? 'curso' : 'programa'}`)
      }
      const conCronograma = await this.estudiantesVigentes(tx, concepto)
      let conPrograma = new Set<number>()
      if (esCurso) {
        const [curso] = await tx
          .select({ estado: cursos.estado, idPrograma: cursos.idPrograma })
          .from(cursos)
          .where(eq(cursos.idCurso, concepto.id))
        if (curso!.estado === 'CANCELADO') throw reglaNegocio('El curso está cancelado')
        if (curso!.idPrograma) {
          conPrograma = await this.estudiantesVigentes(tx, {
            tipo: 'PROGRAMA',
            id: curso!.idPrograma,
          })
        }
      }
      const resultados = []
      for (const idEstudiante of new Set(d.idsEstudiantes)) {
        const estudiante = nombres.get(idEstudiante) ?? '—'
        const falla = !nombres.has(idEstudiante)
          ? 'Estudiante no encontrado'
          : conCronograma.has(idEstudiante)
            ? `Ya tiene un cronograma vigente en este ${esCurso ? 'curso' : 'programa'}`
            : conPrograma.has(idEstudiante)
              ? 'Ya paga el programa que incluye este curso'
              : null
        if (falla) {
          resultados.push({ idEstudiante, estudiante, ok: false, mensaje: falla })
          continue
        }
        await this.crear(tx, concepto, plan, idEstudiante, d.primerVencimiento)
        resultados.push({ idEstudiante, estudiante, ok: true, mensaje: 'Cronograma generado' })
      }
      return resultados
    })
  }

  /** Plan con el que se le cobraría al estudiante si se matricula hoy en el curso. */
  async cobroAlMatricular(
    idEstudiante: number,
    idCurso: number,
    db: Db | Tx = this.db,
  ): Promise<CobroMatricula> {
    const [curso] = await db
      .select({
        idCurso: cursos.idCurso,
        nombre: cursos.nombre,
        idPrograma: cursos.idPrograma,
        programa: programas.nombre,
      })
      .from(cursos)
      .leftJoin(programas, eq(programas.idPrograma, cursos.idPrograma))
      .where(eq(cursos.idCurso, idCurso))
    if (!curso) throw noEncontrado('Curso no encontrado')
    const [planes, vigentes] = await Promise.all([
      this.planes(db),
      db
        .select({ idPrograma: cronogramasPago.idPrograma, idCurso: cronogramasPago.idCurso })
        .from(cronogramasPago)
        .where(
          and(
            eq(cronogramasPago.idEstudiante, idEstudiante),
            eq(cronogramasPago.estado, 'VIGENTE'),
          ),
        ),
    ])
    const plan = planAlMatricular(curso, planes, vigentes.map(conceptoDe))
    if (!plan) return { plan: null }
    return { plan: { ...plan, nombre: plan.tipo === 'CURSO' ? curso.nombre : curso.programa! } }
  }

  async cobroPropio(usr: UsuarioToken, idCurso: number) {
    const est = await this.nucleo.exigirEstudiante(usr.idUsuario)
    return this.cobroAlMatricular(est.idEstudiante, idCurso)
  }

  /**
   * Crea el cronograma de quien se acaba de matricular, con el primer pago hoy. Va en la misma
   * transacción que la matrícula y después de `bloquearEstudiantes`. Devuelve si creó uno.
   */
  async generarAlMatricular(tx: Tx, idEstudiante: number, idCurso: number): Promise<boolean> {
    const { plan } = await this.cobroAlMatricular(idEstudiante, idCurso, tx)
    if (!plan) return false
    await this.crear(tx, plan, plan, idEstudiante, hoyEnLima())
    return true
  }

  /**
   * Pone en fila todo lo que crea cronogramas de un mismo estudiante. Debe ser lo primero de la
   * transacción: así se ven los cronogramas de quien tenía el bloqueo.
   */
  async bloquearEstudiantes(tx: Tx, ids: number[]) {
    if (!ids.length) return
    await tx
      .select({ id: estudiantes.idEstudiante })
      .from(estudiantes)
      .where(inArray(estudiantes.idEstudiante, ids))
      .orderBy(estudiantes.idEstudiante)
      .for('update')
  }

  private async crear(
    tx: Tx,
    concepto: ConceptoPago,
    plan: PlanPagoFormInput,
    idEstudiante: number,
    primerVencimiento: string,
  ) {
    const [nuevo] = await tx
      .insert(cronogramasPago)
      .values({ ...columnas(concepto), idEstudiante })
      .$returningId()
    await tx.insert(cuotas).values(
      planificarCuotas(plan, primerVencimiento).map((c) => ({
        ...c,
        idCronograma: nuevo!.idCronograma,
      })),
    )
  }

  listar() {
    return this.armar()
  }

  async mios(usr: UsuarioToken) {
    const est = await this.nucleo.estudianteDe(usr.idUsuario)
    if (!est) return []
    return this.armar(eq(cronogramasPago.idEstudiante, est.idEstudiante))
  }

  async anular(idCronograma: number) {
    await this.db.transaction(async (tx) => {
      const c = await this.bloquear(tx, idCronograma)
      if (c.estado === 'ANULADO') throw reglaNegocio('El cronograma ya está anulado')
      const [enRevision] = await tx
        .select({ id: pagos.idPago })
        .from(pagos)
        .innerJoin(cuotas, eq(cuotas.idCuota, pagos.idCuota))
        .where(and(eq(cuotas.idCronograma, idCronograma), eq(pagos.estado, 'POR_VERIFICAR')))
        .limit(1)
      if (enRevision) throw reglaNegocio('Primero revisa los pagos por verificar del cronograma')
      await tx
        .update(cronogramasPago)
        .set({ estado: 'ANULADO' })
        .where(eq(cronogramasPago.idCronograma, idCronograma))
    })
    return this.uno(idCronograma)
  }

  async cambiarAcceso(idCronograma: number, cursosDeshabilitados: boolean) {
    await this.db.transaction(async (tx) => {
      await this.exigirVigente(tx, idCronograma)
      await tx
        .update(cronogramasPago)
        .set({ cursosDeshabilitados })
        .where(eq(cronogramasPago.idCronograma, idCronograma))
    })
    return this.uno(idCronograma)
  }

  async reprogramar(idCuota: number, fechaVencimiento: string) {
    const { idCronograma } = await this.cuotaPorId(idCuota)
    await this.db.transaction(async (tx) => {
      await this.exigirVigente(tx, idCronograma)
      if (await this.pagoActivo(tx, idCuota)) {
        throw reglaNegocio('La cuota ya tiene un pago registrado')
      }
      await tx.update(cuotas).set({ fechaVencimiento }).where(eq(cuotas.idCuota, idCuota))
    })
    return this.uno(idCronograma)
  }

  // ---------- Pagos ----------

  /** El estudiante informa su pago y queda por verificar; el del administrador entra verificado. */
  async registrar(usr: UsuarioToken, idCuota: number, d: RegistrarPagoInput) {
    const esAdmin = usr.roles.includes('ADMIN')
    const cuota = await this.cuotaPorId(idCuota)
    if (!esAdmin) {
      const est = await this.nucleo.estudianteDe(usr.idUsuario)
      if (cuota.idEstudiante !== est?.idEstudiante) throw noEncontrado('Cuota no encontrada')
    }
    await this.db.transaction(async (tx) => {
      await this.exigirVigente(tx, cuota.idCronograma)
      const activo = await this.pagoActivo(tx, idCuota)
      if (activo) {
        throw reglaNegocio(
          activo.estado === 'VERIFICADO'
            ? 'La cuota ya está pagada'
            : 'La cuota ya tiene un pago por verificar',
        )
      }
      const numeroOperacion = d.numeroOperacion || null
      if (numeroOperacion && exigeOperacion(d.medio)) {
        const [repetido] = await tx
          .select({ id: pagos.idPago })
          .from(pagos)
          .where(
            and(
              eq(pagos.medio, d.medio),
              eq(pagos.numeroOperacion, numeroOperacion),
              ne(pagos.estado, 'RECHAZADO'),
            ),
          )
          .limit(1)
        if (repetido) throw duplicado('Ese número de operación ya se usó en otro pago')
      }
      await tx.insert(pagos).values({
        idCuota,
        monto: cuota.monto,
        medio: d.medio,
        numeroOperacion,
        fechaPago: d.fechaPago,
        comprobanteUrl: d.comprobanteUrl ?? null,
        registradoPor: usr.idUsuario,
        ...(esAdmin
          ? {
              estado: 'VERIFICADO' as const,
              revisadoPor: usr.idUsuario,
              fechaRevision: new Date(),
            }
          : {}),
      })
    })
    return this.uno(cuota.idCronograma)
  }

  /** Aprueba o rechaza un pago por verificar. Rechazar uno verificado lo anula (error de registro). */
  async revisar(usr: UsuarioToken, idPago: number, d: RevisarPagoInput) {
    const [ref] = await this.db
      .select({ idCronograma: cuotas.idCronograma })
      .from(pagos)
      .innerJoin(cuotas, eq(cuotas.idCuota, pagos.idCuota))
      .where(eq(pagos.idPago, idPago))
    if (!ref) throw noEncontrado('Pago no encontrado')
    await this.db.transaction(async (tx) => {
      await this.exigirVigente(tx, ref.idCronograma)
      const [p] = await tx
        .select({ estado: pagos.estado })
        .from(pagos)
        .where(eq(pagos.idPago, idPago))
      if (p!.estado === 'RECHAZADO') throw reglaNegocio('El pago ya fue rechazado')
      if (p!.estado === 'VERIFICADO' && d.aprobado) throw reglaNegocio('El pago ya fue verificado')
      await tx
        .update(pagos)
        .set({
          estado: d.aprobado ? 'VERIFICADO' : 'RECHAZADO',
          observacion: d.observacion || null,
          revisadoPor: usr.idUsuario,
          fechaRevision: new Date(),
        })
        .where(eq(pagos.idPago, idPago))
    })
    return this.uno(ref.idCronograma)
  }

  async comprobante(usr: UsuarioToken, idPago: number) {
    const [p] = await this.db
      .select({ url: pagos.comprobanteUrl, idEstudiante: cronogramasPago.idEstudiante })
      .from(pagos)
      .innerJoin(cuotas, eq(cuotas.idCuota, pagos.idCuota))
      .innerJoin(cronogramasPago, eq(cronogramasPago.idCronograma, cuotas.idCronograma))
      .where(eq(pagos.idPago, idPago))
    const propio =
      usr.roles.includes('ADMIN') ||
      (await this.nucleo.estudianteDe(usr.idUsuario))?.idEstudiante === p?.idEstudiante
    if (!p?.url || !propio) throw noEncontrado('El pago no tiene comprobante')
    return { url: p.url }
  }

  // ---------- Apoyo ----------

  /**
   * Debe ser la primera consulta de la transacción: con REPEATABLE READ, lo que se lea
   * después ya ve los cambios de quien tenía el bloqueo.
   */
  private async bloquear(tx: Tx, idCronograma: number) {
    const [c] = await tx
      .select()
      .from(cronogramasPago)
      .where(eq(cronogramasPago.idCronograma, idCronograma))
      .for('update')
    if (!c) throw noEncontrado('Cronograma no encontrado')
    return c
  }

  private async exigirVigente(tx: Tx, idCronograma: number) {
    const c = await this.bloquear(tx, idCronograma)
    if (c.estado === 'ANULADO') throw reglaNegocio('El cronograma está anulado')
  }

  private async pagoActivo(tx: Tx, idCuota: number) {
    const [p] = await tx
      .select({ estado: pagos.estado })
      .from(pagos)
      .where(and(eq(pagos.idCuota, idCuota), ne(pagos.estado, 'RECHAZADO')))
      .limit(1)
    return p
  }

  private async cuotaPorId(idCuota: number) {
    const [c] = await this.db
      .select({
        idCronograma: cuotas.idCronograma,
        monto: cuotas.monto,
        idEstudiante: cronogramasPago.idEstudiante,
      })
      .from(cuotas)
      .innerJoin(cronogramasPago, eq(cronogramasPago.idCronograma, cuotas.idCronograma))
      .where(eq(cuotas.idCuota, idCuota))
    if (!c) throw noEncontrado('Cuota no encontrada')
    return c
  }

  /** Estudiantes con un cronograma vigente de ese programa o curso. */
  private async estudiantesVigentes(tx: Tx, { tipo, id }: ConceptoPago) {
    const filas = await tx
      .select({ id: cronogramasPago.idEstudiante })
      .from(cronogramasPago)
      .where(
        and(
          eq(tipo === 'CURSO' ? cronogramasPago.idCurso : cronogramasPago.idPrograma, id),
          eq(cronogramasPago.estado, 'VIGENTE'),
        ),
      )
    return new Set(filas.map((f) => f.id))
  }

  private async uno(idCronograma: number): Promise<Cronograma> {
    const [c] = await this.armar(eq(cronogramasPago.idCronograma, idCronograma))
    if (!c) throw noEncontrado('Cronograma no encontrado')
    return c
  }

  private async armar(filtro?: SQL): Promise<Cronograma[]> {
    const filas = await this.db
      .select({ c: cronogramasPago, programa: programas.nombre, curso: cursos.nombre })
      .from(cronogramasPago)
      .leftJoin(programas, eq(programas.idPrograma, cronogramasPago.idPrograma))
      .leftJoin(cursos, eq(cursos.idCurso, cronogramasPago.idCurso))
      .where(filtro)
      .orderBy(desc(cronogramasPago.idCronograma))
    if (!filas.length) return []
    const ids = filas.map((f) => f.c.idCronograma)
    const [nombres, filasCuotas, filasPagos] = await Promise.all([
      this.nucleo.nombresEstudiantes(filas.map((f) => f.c.idEstudiante)),
      this.db.select().from(cuotas).where(inArray(cuotas.idCronograma, ids)),
      // Sin la imagen del comprobante, que puede pesar cientos de KB por pago.
      this.db
        .select({
          idPago: pagos.idPago,
          idCuota: pagos.idCuota,
          monto: pagos.monto,
          medio: pagos.medio,
          numeroOperacion: pagos.numeroOperacion,
          fechaPago: pagos.fechaPago,
          estado: pagos.estado,
          observacion: pagos.observacion,
          tieneComprobante: sql<number>`${pagos.comprobanteUrl} IS NOT NULL`.mapWith(Boolean),
          fechaRegistro: pagos.fechaRegistro,
        })
        .from(pagos)
        .innerJoin(cuotas, eq(cuotas.idCuota, pagos.idCuota))
        .where(inArray(cuotas.idCronograma, ids)),
    ])
    return filas.map(({ c, programa, curso }) =>
      armarCronograma(
        {
          idCronograma: c.idCronograma,
          concepto: { ...conceptoDe(c), nombre: curso ?? programa ?? '—' },
          idEstudiante: c.idEstudiante,
          estudiante: nombres.get(c.idEstudiante) ?? '—',
          estado: c.estado,
          cursosDeshabilitados: c.cursosDeshabilitados,
          fechaCreacion: iso(c.fechaCreacion),
        },
        filasCuotas
          .filter((q) => q.idCronograma === c.idCronograma)
          .map(({ idCronograma: _c, ...q }) => ({
            ...q,
            pagos: filasPagos
              .filter((p) => p.idCuota === q.idCuota)
              .map((p) => ({ ...p, fechaRegistro: iso(p.fechaRegistro) })),
          })),
      ),
    )
  }
}
