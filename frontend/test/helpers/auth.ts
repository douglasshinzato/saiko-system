export interface TestUser {
  id: string
  name: string
  role: 'ADMIN' | 'COLABORADOR'
}

export const admin: TestUser = { id: 'u1', name: 'Conceição', role: 'ADMIN' }
export const employee: TestUser = { id: 'u2', name: 'João', role: 'COLABORADOR' }

// Mesmo formato do JWT da API: base64url com texto UTF-8. A assinatura não é lida pela interface.
export function tokenFor(user: TestUser): string {
  const bytes = new TextEncoder().encode(JSON.stringify(user))
  const payload = btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
  return `header.${payload}.signature`
}

export function saveSession(user: TestUser): string {
  const token = tokenFor(user)
  localStorage.setItem('saiko-token', token)
  return token
}
