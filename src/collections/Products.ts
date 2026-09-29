import type { CollectionConfig } from 'payload'
import { crmAccess } from './access'

// Deliberately has no Products-specific AI tool. It exercises config-driven discovery.
export const Products: CollectionConfig = {
  slug: 'products',
  labels: { singular: 'Product', plural: 'Products' },
  access: crmAccess,
  admin: { useAsTitle: 'name', group: 'Commerce', defaultColumns: ['name', 'price', 'status'] },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'description', type: 'textarea' },
    { name: 'price', type: 'number', required: true, min: 0 },
    { name: 'status', type: 'select', required: true, defaultValue: 'active', options: ['draft', 'active', 'archived'] },
  ],
}
