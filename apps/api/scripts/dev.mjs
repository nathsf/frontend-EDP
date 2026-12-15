// Modo desarrollo: Vite recompila al guardar y se reinicia el proceso de Node.
import { spawn } from 'node:child_process'
import { build } from 'vite'

let hijo = null
function reiniciar() {
  if (hijo) hijo.kill()
  hijo = spawn(process.execPath, ['--enable-source-maps', 'dist/main.js'], { stdio: 'inherit' })
}

const watcher = await build({ mode: 'development', build: { watch: {} }, logLevel: 'warn' })
watcher.on('event', (e) => {
  if (e.code === 'END') reiniciar()
  if (e.code === 'ERROR') console.error(e.error)
})
process.on('SIGINT', () => {
  hijo?.kill()
  process.exit(0)
})
