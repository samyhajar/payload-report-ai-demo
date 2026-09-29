import type { Access, FieldAccess } from 'payload'
export const authenticated: Access = ({ req }) => Boolean(req.user)
export const adminOnly: Access = ({ req }) => req.user?.role === 'admin'
export const managers: Access = ({ req }) => ['admin', 'manager'].includes(req.user?.role ?? '')
export const adminField: FieldAccess = ({ req }) => req.user?.role === 'admin'
export const crmAccess = { read: authenticated, create: managers, update: managers, delete: adminOnly }
