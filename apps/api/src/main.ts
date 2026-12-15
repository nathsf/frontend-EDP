import { Logger } from '@nestjs/common'
import { crearAplicacion } from './aplicacion'
import { cargarArchivoEnv, leerEntorno } from './config/entorno'

cargarArchivoEnv()
const entorno = leerEntorno()
const app = await crearAplicacion(entorno)
await app.listen(entorno.PORT)
new Logger('API').log(`Escuchando en http://localhost:${entorno.PORT}/api/v1`)
