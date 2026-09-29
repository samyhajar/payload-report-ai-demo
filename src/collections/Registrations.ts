import type { CollectionConfig } from 'payload'
import { crmAccess } from './access'
export const Registrations: CollectionConfig = {
  slug: 'registrations', access: crmAccess,
  admin: { group: 'CRM', defaultColumns: ['event','contact','status','registrationDate'] },
  fields: [
    { name: 'event', type: 'relationship', relationTo: 'events', required: true, index: true },
    { name: 'contact', type: 'relationship', relationTo: 'contacts', required: true },
    { name: 'status', type: 'select', required: true, defaultValue: 'registered', options: ['registered','confirmed','cancelled','attended','no-show'] },
    { name: 'registrationDate', type: 'date', required: true, index: true, defaultValue: () => new Date().toISOString() },
    { name: 'notes', type: 'textarea' },
  ],
}
