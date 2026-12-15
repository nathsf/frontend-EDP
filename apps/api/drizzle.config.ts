import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'mysql',
  schema: './src/database/schema.ts',
  out: '../../db/migrations',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'mysql://escuela:escuela@localhost:3306/escuela_digital',
  },
})
