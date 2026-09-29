'use client'

import { SelectInput, useField, useFormFields } from '@payloadcms/ui'
import type { OptionObject, SelectFieldClientProps } from 'payload'
import { availableCollectionOptions } from '../../lib/collectionAccess'

export function UniqueCollectionSelect({ field, path, readOnly }: SelectFieldClientProps) {
  const { setValue, showError, value } = useField<string>({ path })
  const selected = useFormFields(([fields]) => Object.entries(fields)
    .filter(([key]) => /^collectionAccess\.\d+\.collection$/.test(key) && key !== path)
    .map(([, state]) => String(state.value || ''))
    .filter(Boolean))
  const options = availableCollectionOptions(field.options as OptionObject[], selected, value)

  return <SelectInput
    label={field.label}
    name={field.name}
    onChange={option => setValue(Array.isArray(option) ? undefined : option?.value)}
    options={options}
    path={path}
    readOnly={readOnly}
    required={field.required}
    showError={showError}
    value={value}
  />
}
