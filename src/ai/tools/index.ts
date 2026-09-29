import { z } from 'zod'
import { propose } from '../actions'
import { createEventSchema, createTaskSchema } from './schemas'
import { defineTool } from './types'
import * as read from './read'
export const tools = [read.searchContacts, read.searchOrganizations, read.searchEvents, read.getEvent, read.registrationStatistics, read.generateKPIReport,
  defineTool('create_event', 'Prepare an event proposal. Does NOT create a record. The user must click the confirmation button.', createEventSchema, (args,ctx) => propose('create_event',args,ctx), 'write'),
  defineTool('create_task', 'Prepare a task proposal. Does NOT create a record. The user must click the confirmation button.', createTaskSchema, (args,ctx) => propose('create_task',args,ctx), 'write'),
]
export const toolDefinitions = tools.map(t => ({ type: 'function' as const, function: { name: t.name, description: t.description, parameters: z.toJSONSchema(t.schema) } }))
