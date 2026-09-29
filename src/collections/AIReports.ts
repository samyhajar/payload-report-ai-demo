import type { Access, CollectionConfig } from 'payload'

const ownOrAdmin: Access = ({ req }) => {
  if (!req.user) return false
  return req.user.role === 'admin' ? true : { owner: { equals: req.user.id } }
}

export const AIReports: CollectionConfig = {
  slug: 'ai-reports',
  labels: { singular: 'Report', plural: 'Reports' },
  admin: {
    group: 'AI Assistant',
    useAsTitle: 'title',
    defaultColumns: ['title', 'owner', 'status', 'reportType', 'createdAt', 'updatedAt'],
    description: 'Persistent structured reports generated through the AI Assistant.',
  },
  access: {
    read: ownOrAdmin,
    create: ({ req }) => Boolean(req.user),
    update: ownOrAdmin,
    delete: ownOrAdmin,
  },
  hooks: {
    beforeChange: [({ data, operation, req }) => {
      if (!req.user) return data
      if (operation === 'create') return { ...data, owner: req.user.id }
      if (req.user.role !== 'admin') return { ...data, owner: req.user.id }
      return data
    }],
  },
  fields: [
    { name: 'reportPreview', type: 'ui', admin: { components: { Field: '/src/components/reports/ReportPreview#ReportPreview' } } },
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Overview',
          fields: [
            { name: 'title', type: 'text', required: true },
            { name: 'description', type: 'textarea' },
            { type: 'row', fields: [
              { name: 'status', type: 'select', required: true, defaultValue: 'draft', options: ['draft', 'saved', 'archived'] },
              { name: 'reportType', type: 'text', required: true, defaultValue: 'general' },
              { name: 'owner', type: 'relationship', relationTo: 'users', required: true, index: true, access: { update: ({ req }) => req.user?.role === 'admin' } },
            ] },
            { name: 'period', type: 'group', fields: [{ name: 'from', type: 'date' }, { name: 'to', type: 'date' }] },
            { name: 'comparisonPeriod', type: 'group', fields: [{ name: 'from', type: 'date' }, { name: 'to', type: 'date' }] },
            { name: 'sourceCollections', type: 'array', fields: [{ name: 'collection', type: 'text', required: true }] },
            { name: 'metrics', type: 'array', fields: [
              { type: 'row', fields: [{ name: 'key', type: 'text', required: true }, { name: 'label', type: 'text', required: true }, { name: 'unit', type: 'select', options: ['count', 'percent', 'currency', 'number'] }] },
              { type: 'row', fields: [{ name: 'value', type: 'number' }, { name: 'previousValue', type: 'number' }, { name: 'changeValue', type: 'number' }, { name: 'changePercent', type: 'number' }] },
            ] },
          ],
        },
        {
          label: 'Report',
          fields: [
            { name: 'summary', type: 'textarea' },
            { name: 'markdown', type: 'textarea' },
            { name: 'sections', type: 'array', fields: [{ name: 'heading', type: 'text', required: true }, { name: 'markdown', type: 'textarea' }, { name: 'structuredData', type: 'json' }] },
          ],
        },
        {
          label: 'Data',
          fields: [
            { name: 'filters', type: 'json' },
            { name: 'structuredData', type: 'json' },
            { name: 'configuration', type: 'json' },
            { name: 'generatedAt', type: 'date', required: true },
          ],
        },
      ],
    },
  ],
}
