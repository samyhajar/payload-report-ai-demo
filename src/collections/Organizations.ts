import type { CollectionConfig } from 'payload'
import { crmAccess } from './access'
export const Organizations: CollectionConfig = {
  slug: 'organizations', access: crmAccess,
  admin: { useAsTitle: 'name', group: 'CRM', defaultColumns: ['name','type','status','email'] },
  fields: [
    { name: 'name', type: 'text', required: true, index: true },
    { name: 'type', type: 'text' }, { name: 'website', type: 'text' },
    { name: 'email', type: 'email' }, { name: 'phone', type: 'text' },
    { name: 'address', type: 'textarea' }, { name: 'notes', type: 'textarea' },
    { name: 'status', type: 'select', required: true, defaultValue: 'active', options: ['active','inactive','prospect'] },
  ],
}
