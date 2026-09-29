import type { CollectionConfig } from 'payload'
import { crmAccess } from './access'
export const Tasks: CollectionConfig = {
  slug: 'tasks', access: crmAccess,
  admin: { useAsTitle: 'title', group: 'CRM', defaultColumns: ['title','dueDate','priority','status'] },
  fields: [
    { name: 'title', type: 'text', required: true }, { name: 'description', type: 'textarea' },
    { name: 'dueDate', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } } },
    { name: 'status', type: 'select', required: true, defaultValue: 'open', options: ['open','in-progress','done','cancelled'] },
    { name: 'priority', type: 'select', required: true, defaultValue: 'medium', options: ['low','medium','high'] },
    { name: 'contact', type: 'relationship', relationTo: 'contacts' },
    { name: 'organization', type: 'relationship', relationTo: 'organizations' },
    { name: 'event', type: 'relationship', relationTo: 'events' },
    { name: 'assignedTo', type: 'relationship', relationTo: 'users' },
    { name: 'aiActionId', type: 'text', unique: true, admin: { hidden: true }, access: { read: () => false, update: () => false } },
  ],
}
