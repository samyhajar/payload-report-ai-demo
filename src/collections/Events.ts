import type { CollectionConfig } from 'payload'
import { crmAccess } from './access'
export const Events: CollectionConfig = {
  slug: 'events', access: crmAccess,
  admin: { useAsTitle: 'title', group: 'CRM', defaultColumns: ['title','startDate','location','status'] },
  fields: [
    { name: 'title', type: 'text', required: true }, { name: 'description', type: 'textarea' },
    { name: 'startDate', type: 'date', required: true, index: true, admin: { date: { pickerAppearance: 'dayAndTime' } } },
    { name: 'endDate', type: 'date', validate: (value, { siblingData }) => { const start = (siblingData as { startDate?: string })?.startDate; return !value || !start || new Date(value).getTime() > Date.parse(start) || 'End must be after start.' } },
    { name: 'location', type: 'text' }, { name: 'capacity', type: 'number', min: 1 },
    { name: 'status', type: 'select', required: true, defaultValue: 'planned', options: ['draft','planned','completed','cancelled'] },
    { name: 'organization', type: 'relationship', relationTo: 'organizations' },
    { name: 'aiActionId', type: 'text', unique: true, admin: { hidden: true }, access: { read: () => false, update: () => false } },
  ],
}
