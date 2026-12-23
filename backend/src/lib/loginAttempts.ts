import { createHash } from 'node:crypto'

// Limite de senhas erradas por usuário. Conta também os usuários que não existem, para a
// resposta não revelar quais existem. Fica na memória: supõe uma única instância da API, e
// reiniciá-la zera a contagem.
const MAX_FAILURES = 5
export const BLOCK_MINUTES = 15

const attempts = new Map<string, { count: number; expiresAt: number }>()

// O nome vem de quem ainda não entrou e pode ser enorme: guarda só o resumo dele
const keyOf = (username: string) => createHash('sha256').update(username).digest('base64')

// Conta a tentativa antes de conferir a senha, para que várias ao mesmo tempo não passem do
// limite. Devolve false se o usuário estiver bloqueado; insistir não aumenta o bloqueio.
export function startLoginAttempt(username: string) {
  const now = Date.now()
  for (const [key, { expiresAt }] of attempts) if (expiresAt <= now) attempts.delete(key)

  const key = keyOf(username)
  const count = attempts.get(key)?.count ?? 0
  if (count >= MAX_FAILURES) return false
  attempts.set(key, { count: count + 1, expiresAt: now + BLOCK_MINUTES * 60_000 })
  return true
}

// Depois de entrar com a senha certa ou de um administrador redefinir a senha
export const clearLoginAttempts = (username: string) => attempts.delete(keyOf(username))
