import { randomBytes } from 'node:crypto'

const SESSION_TTL_MS = 30 * 60 * 1000

interface Session { userId: string; expiresAt: number }

const sessions = new Map<string, Session>()

export function createSession(userId: string): { token: string; expiresAt: number } {
  const token = randomBytes(32).toString('hex')
  const expiresAt = Date.now() + SESSION_TTL_MS
  sessions.set(token, { userId, expiresAt })
  return { token, expiresAt }
}

export type SessionResult = { ok: true; userId: string } | { ok: false }

export function validateSession(token: string | undefined): SessionResult {
  if (!token) return { ok: false }
  const session = sessions.get(token)
  if (!session) return { ok: false }
  if (session.expiresAt <= Date.now()) {
    sessions.delete(token)
    return { ok: false }
  }
  return { ok: true, userId: session.userId }
}
