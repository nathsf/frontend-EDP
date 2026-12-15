import { Inject, Injectable } from '@nestjs/common'
import type { Certificado } from '@escuela/shared'
import { randomBytes } from 'node:crypto'
import { and, eq, inArray, type SQL } from 'drizzle-orm'
import { duplicado, noEncontrado, reglaNegocio } from '../../common/errores'
import { iso } from '../../common/fechas'
import { DB, type Db, type DbOTx } from '../../database/conexion'
import {
  certificados,
  cursos,
  estudiantes,
  matriculas,
  tiposDocumento,
  usuarios,
} from '../../database/schema'
import type { MatriculaFila } from '../../nucleo/nucleo.service'

const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const sufijo = () => Array.from(randomBytes(6), (b) => ALFABETO[b % ALFABETO.length]).join('')

@Injectable()
export class CertificadosService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async listar(filtro?: SQL, db: DbOTx = this.db): Promise<Certificado[]> {
    const filas = await db
      .select({
        c: certificados,
        curso: cursos.nombre,
        notaFinal: matriculas.notaFinal,
      })
      .from(certificados)
      .innerJoin(matriculas, eq(matriculas.idMatricula, certificados.idMatricula))
      .innerJoin(cursos, eq(cursos.idCurso, matriculas.idCurso))
      .where(filtro)
      .orderBy(certificados.idCertificado)
    return filas.map(({ c, curso, notaFinal }) => ({
      idCertificado: c.idCertificado,
      idMatricula: c.idMatricula,
      codigoValidacion: c.codigoValidacion,
      nombreEstudiante: c.nombreEstudiante,
      tipoDocumento: c.tipoDocumento,
      numeroDocumento: c.numeroDocumento,
      curso,
      notaFinal: notaFinal ?? 0,
      fechaEmision: iso(c.fechaEmision),
      estado: c.estado,
      // Pendiente: job que genera el PDF y lo sube a S3/R2. Mientras, el navegador lo genera.
      urlPdf: c.urlPdf,
    }))
  }

  async delUsuario(idUsuario: number) {
    const [est] = await this.db
      .select()
      .from(estudiantes)
      .where(eq(estudiantes.idUsuario, idUsuario))
    if (!est) return []
    const mats = await this.db
      .select({ id: matriculas.idMatricula })
      .from(matriculas)
      .where(eq(matriculas.idEstudiante, est.idEstudiante))
    if (!mats.length) return []
    return this.listar(
      inArray(
        certificados.idMatricula,
        mats.map((m) => m.id),
      ),
    )
  }

  async porId(id: number, db: DbOTx = this.db) {
    const [c] = await this.listar(eq(certificados.idCertificado, id), db)
    if (!c) throw noEncontrado('Certificado no encontrado')
    return c
  }

  async validar(codigo: string) {
    const [c] = await this.listar(eq(certificados.codigoValidacion, codigo.trim().toUpperCase()))
    if (!c) throw noEncontrado('No existe un certificado con ese código')
    return c
  }

  async anular(id: number) {
    await this.porId(id)
    await this.db
      .update(certificados)
      .set({ estado: 'ANULADO' })
      .where(eq(certificados.idCertificado, id))
    return this.porId(id)
  }

  /** Emisión manual del admin para una matrícula aprobada (p. ej. si faltaba el documento). */
  async emitirManual(idMatricula: number) {
    return this.db.transaction(async (tx) => {
      const [m] = await tx
        .select()
        .from(matriculas)
        .where(eq(matriculas.idMatricula, idMatricula))
        .for('update')
      if (!m) throw noEncontrado('Matrícula no encontrada')
      if (m.resultado !== 'APROBADO') {
        throw reglaNegocio('Solo se emite certificado a matrículas aprobadas')
      }
      if (await this.emitidoDe(idMatricula, tx)) {
        throw duplicado('La matrícula ya tiene un certificado emitido')
      }
      const id = await this.sincronizar(m, tx)
      if (!id) {
        throw reglaNegocio('El alumno debe registrar su documento antes de emitir el certificado')
      }
      return this.porId(id, tx)
    })
  }

  private async emitidoDe(idMatricula: number, db: DbOTx) {
    const [c] = await db
      .select()
      .from(certificados)
      .where(and(eq(certificados.idMatricula, idMatricula), eq(certificados.estado, 'EMITIDO')))
    return c
  }

  /**
   * Reglas de los triggers de certificados: si la matrícula queda APROBADA se emite
   * (si el alumno tiene documento); si deja de estarlo, se anula el emitido.
   * Devuelve el id del certificado emitido, si hay uno.
   */
  async sincronizar(m: MatriculaFila, db: DbOTx): Promise<number | null> {
    const emitido = await this.emitidoDe(m.idMatricula, db)
    if (m.resultado !== 'APROBADO') {
      if (emitido) {
        await db
          .update(certificados)
          .set({ estado: 'ANULADO' })
          .where(eq(certificados.idCertificado, emitido.idCertificado))
      }
      return null
    }
    if (emitido) return emitido.idCertificado
    const [datos] = await db
      .select({
        nombres: usuarios.nombres,
        apellidos: usuarios.apellidos,
        numeroDocumento: usuarios.numeroDocumento,
        tipo: tiposDocumento.codigo,
        codigoCurso: cursos.codigo,
      })
      .from(estudiantes)
      .innerJoin(usuarios, eq(usuarios.idUsuario, estudiantes.idUsuario))
      .leftJoin(tiposDocumento, eq(tiposDocumento.idTipoDocumento, usuarios.idTipoDocumento))
      .innerJoin(cursos, eq(cursos.idCurso, m.idCurso))
      .where(eq(estudiantes.idEstudiante, m.idEstudiante))
    if (!datos?.tipo || !datos.numeroDocumento) return null
    const [nuevo] = await db
      .insert(certificados)
      .values({
        idMatricula: m.idMatricula,
        codigoValidacion: `EDP-${datos.codigoCurso.replace(/-/g, '')}-${sufijo()}`,
        nombreEstudiante: `${datos.nombres} ${datos.apellidos}`,
        tipoDocumento: datos.tipo,
        numeroDocumento: datos.numeroDocumento,
      })
      .$returningId()
    return nuevo!.idCertificado
  }
}
