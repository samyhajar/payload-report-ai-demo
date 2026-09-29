export function duplicateCollectionSlugs(rows: unknown[]) {
  const seen = new Set<string>()
  const duplicates = new Set<string>()
  for (const row of rows) {
    const slug = row && typeof row === 'object' && 'collection' in row ? String(row.collection || '') : ''
    if (!slug) continue
    if (seen.has(slug)) duplicates.add(slug)
    seen.add(slug)
  }
  return [...duplicates]
}

export function availableCollectionOptions<T extends { value: string }>(options: T[], selected: string[], current?: string) {
  return options.filter(option => option.value === current || !selected.includes(option.value))
}
