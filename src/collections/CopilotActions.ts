import type { CollectionConfig } from 'payload'
// Private server-owned proposals. Never exposed through Payload REST or GraphQL.
export const CopilotActions: CollectionConfig = {
  slug: 'copilot-actions', admin: { hidden: true },
  access: { read: () => false, create: () => false, update: () => false, delete: () => false },
  fields: [
    { name: 'nonce', type: 'text', required: true, unique: true },
    { name: 'owner', type: 'relationship', relationTo: 'users', required: true },
    { name: 'tool', type: 'select', required: true, options: ['create_event','create_task','create_record','update_record'] },
    { name: 'arguments', type: 'json', required: true },
    { name: 'expiresAt', type: 'date', required: true },
    { name: 'status', type: 'select', required: true, defaultValue: 'pending', options: ['pending','completed','cancelled'] },
    { name: 'result', type: 'json' },
  ],
}
