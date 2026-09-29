import 'dotenv/config'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildConfig } from 'payload'
import { postgresAdapter } from '@payloadcms/db-postgres'
import { Users } from './src/collections/Users'
import { Organizations } from './src/collections/Organizations'
import { Contacts } from './src/collections/Contacts'
import { Events } from './src/collections/Events'
import { Registrations } from './src/collections/Registrations'
import { Tasks } from './src/collections/Tasks'
import { CopilotActions } from './src/collections/CopilotActions'
const dirname = path.dirname(fileURLToPath(import.meta.url))
export default buildConfig({
  secret: process.env.PAYLOAD_SECRET || '',
  admin: {
    user: 'users', importMap: { baseDir: dirname },
    meta: { titleSuffix: ' · Payload Copilot' },
    components: { providers: ['/src/components/ai/CopilotProvider#CopilotProvider'], beforeDashboard: ['/src/components/DashboardIntro#DashboardIntro'] },
  },
  collections: [Users, Organizations, Contacts, Events, Registrations, Tasks, CopilotActions],
  db: postgresAdapter({ pool: { connectionString: process.env.DATABASE_URL }, push: process.env.NODE_ENV !== 'production' }),
  typescript: { outputFile: path.resolve(dirname, 'src/payload-types.ts') },
})
