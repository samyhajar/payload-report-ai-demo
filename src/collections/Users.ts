import type { CollectionConfig } from 'payload'
import { adminField, adminOnly, authenticated } from './access'
export const Users: CollectionConfig = {
  slug: 'users', auth: true, admin: { useAsTitle: 'name', group: 'Administration' },
  access: { read: authenticated, create: adminOnly, delete: adminOnly,
    update: ({ req }) => req.user?.role === 'admin' ? true : req.user ? { id: { equals: req.user.id } } : false },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'role', type: 'select', required: true, defaultValue: 'user', options: ['admin','manager','user'], access: { create: adminField, update: adminField } },
  ],
}
