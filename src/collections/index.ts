import type { CollectionConfig } from 'payload'
import { Contacts } from './Contacts'
import { CopilotActions } from './CopilotActions'
import { AIReports } from './AIReports'
import { Events } from './Events'
import { Organizations } from './Organizations'
import { Products } from './Products'
import { Registrations } from './Registrations'
import { Tasks } from './Tasks'
import { Users } from './Users'

export const payloadCollections: CollectionConfig[] = [
  Users,
  Organizations,
  Contacts,
  Events,
  Registrations,
  Tasks,
  Products,
  AIReports,
  CopilotActions,
]

export const internalCollectionSlugs = new Set(['users', 'ai-reports', 'copilot-actions'])
