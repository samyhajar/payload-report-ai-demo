import { ValidationError, type CollectionConfig, type GlobalConfig } from 'payload'
import { adminField, adminOnly } from '../collections/access'
import { internalCollectionSlugs } from '../collections'
import { duplicateCollectionSlugs } from '../lib/collectionAccess'

function labelOf(collection: CollectionConfig) {
  const label = collection.labels?.plural
  return typeof label === 'string' ? label : collection.slug.replace(/(^|-)(\w)/g, (_, __, c: string) => ` ${c.toUpperCase()}`).trim()
}

function defaultAccess(collections: CollectionConfig[]) {
  return collections.map(({ slug }) => {
    const enabled = !internalCollectionSlugs.has(slug)
    return {
      collection: slug,
      enabled,
      read: enabled,
      create: enabled && (slug === 'events' || slug === 'tasks'),
      update: false,
      delete: false,
      exposedFields: '',
    }
  })
}

export function createAISettingsGlobal(collections: CollectionConfig[]): GlobalConfig {
  return {
    slug: 'ai-assistant',
    label: 'Settings',
    admin: {
      group: 'AI Assistant',
      hidden: ({ user }) => user?.role !== 'admin',
      description: 'Configure the embedded assistant, provider, and its additional data-access restrictions.',
    },
    access: { read: adminOnly, update: adminOnly },
    hooks: {
      beforeValidate: [({ data, req }) => {
        const rows = Array.isArray(data?.collectionAccess) ? data.collectionAccess : []
        const duplicates = duplicateCollectionSlugs(rows)
        if (duplicates.length) throw new ValidationError({
          global: 'ai-assistant',
          req,
          errors: [{ path: 'collectionAccess', message: `Each collection can only be configured once. Remove duplicate ${duplicates.join(', ')}.` }],
        })
        return data
      }],
    },
    fields: [
      {
        type: 'tabs',
        tabs: [
          {
            label: 'General',
            fields: [
              { name: 'enabled', type: 'checkbox', defaultValue: true, label: 'Assistant enabled' },
              { name: 'assistantName', type: 'text', label: 'Assistant display name', admin: { description: 'Optional. Overrides the organization-based name.' } },
              { name: 'organizationName', type: 'text', label: 'Organization / project name' },
              { name: 'showFloatingButton', type: 'checkbox', defaultValue: true, label: 'Show floating assistant button' },
              { name: 'welcomeMessage', type: 'textarea', defaultValue: 'How can I help you?', label: 'Default welcome message' },
            ],
          },
          {
            label: 'Provider',
            fields: [
              {
                name: 'provider',
                type: 'select',
                required: true,
                defaultValue: 'ollama',
                options: [{ label: 'Ollama', value: 'ollama' }],
                admin: { description: 'Provider-neutral configuration; more providers can be registered later.' },
              },
              { name: 'model', type: 'text', defaultValue: 'gpt-oss:120b', label: 'Model' },
              { name: 'baseURL', type: 'text', defaultValue: 'https://ollama.com/api', label: 'API base URL' },
              {
                name: 'apiKey',
                type: 'text',
                label: 'API key / credential',
                access: { read: () => false, update: adminField },
                admin: { description: 'Write-only in the Admin UI. Leave blank to use OLLAMA_API_KEY from the server environment.' },
              },
            ],
          },
          {
            label: 'AI Access',
            fields: [
              {
                name: 'collectionAccess',
                type: 'array',
                label: 'Collection access',
                defaultValue: defaultAccess(collections),
                admin: { description: 'AI permissions only restrict access. Payload user permissions are always enforced as well.' },
                fields: [
                  {
                    name: 'collection',
                    type: 'select',
                    required: true,
                    options: collections.map(collection => ({ label: labelOf(collection), value: collection.slug })),
                    admin: { components: { Field: '/src/components/settings/UniqueCollectionSelect#UniqueCollectionSelect' } },
                  },
                  { name: 'enabled', type: 'checkbox', defaultValue: false, label: 'AI enabled' },
                  { type: 'row', fields: [
                    { name: 'read', type: 'checkbox', defaultValue: false },
                    { name: 'create', type: 'checkbox', defaultValue: false },
                    { name: 'update', type: 'checkbox', defaultValue: false },
                    { name: 'delete', type: 'checkbox', defaultValue: false },
                  ] },
                  {
                    name: 'exposedFields',
                    type: 'textarea',
                    label: 'AI-visible fields',
                    admin: { description: 'Optional comma-separated allowlist. Empty uses safe discovered fields; hidden and sensitive-looking fields are always excluded.' },
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  }
}
