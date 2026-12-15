import swc from 'unplugin-swc'
import { defineConfig } from 'vitest/config'

/**
 * Vite compila el API para Node en un solo archivo (dist/main.js) e incluye
 * el código de @escuela/shared. SWC se encarga de los decoradores de NestJS
 * (emitDecoratorMetadata), que esbuild no soporta.
 */
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  build: {
    ssr: 'src/main.ts',
    outDir: 'dist',
    target: 'node22',
    sourcemap: true,
    emptyOutDir: true,
  },
  ssr: {
    noExternal: ['@escuela/shared'],
  },
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
})
