import 'dotenv/config'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildConfig } from 'payload'
import { postgresAdapter } from '@payloadcms/db-postgres'
import { payloadCollections } from './src/collections'
import { createAISettingsGlobal } from './src/globals/AISettings'
const dirname = path.dirname(fileURLToPath(import.meta.url))
export default buildConfig({
  secret: process.env.PAYLOAD_SECRET || '',
  admin: {
    user: 'users', importMap: { baseDir: dirname },
    meta: { titleSuffix: ' · AI Assistant' },
    components: { providers: ['/src/components/ai/AssistantProvider#AssistantProvider'], beforeDashboard: ['/src/components/DashboardIntro#DashboardIntro'] },
  },
  collections: payloadCollections,
  globals: [createAISettingsGlobal(payloadCollections)],
  db: postgresAdapter({ pool: { connectionString: process.env.DATABASE_URL }, push: process.env.NODE_ENV !== 'production' }),
  typescript: { outputFile: path.resolve(dirname, 'src/payload-types.ts') },
})
