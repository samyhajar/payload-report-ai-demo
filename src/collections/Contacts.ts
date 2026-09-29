import type { CollectionConfig } from 'payload'
import { crmAccess } from './access'
export const Contacts: CollectionConfig = {
  slug: 'contacts', access: crmAccess,
  admin: { useAsTitle: 'lastName', group: 'CRM', defaultColumns: ['firstName','lastName','organization','email'] },
  fields: [
    { name: 'firstName', type: 'text', required: true }, { name: 'lastName', type: 'text', required: true },
    { name: 'email', type: 'email', required: true }, { name: 'phone', type: 'text' },
    { name: 'jobTitle', type: 'text' }, { name: 'organization', type: 'relationship', relationTo: 'organizations', index: true },
    { name: 'status', type: 'select', required: true, defaultValue: 'active', options: ['active','inactive','lead'] },
    { name: 'notes', type: 'textarea' },
  ],
}
