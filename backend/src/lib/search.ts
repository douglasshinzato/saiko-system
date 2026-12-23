// O Prisma não escapa os curingas do LIKE: sem isto, "%" encontraria qualquer registro
export const containsText = (search: string) => ({
  contains: search.replace(/[\\%_]/g, '\\$&'),
  mode: 'insensitive' as const,
})
