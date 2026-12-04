import { STORIES, STAGES, STAGES_BY_STORY, MOCK_PULL_REQUEST, type Story } from '../data/mock'
import type { QaLiveEvent, QaReport } from '../data/qa'

const baseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')

export interface RunEvent {
  type: 'stage-start' | 'stage-log' | 'stage-done' | 'complete' | 'stopped' | 'failed' | 'qa'
  stage: number
  agent?: string
  message?: string
  tokens?: number
  qa?: QaLiveEvent
}
export interface PullRequest { id: string; runId?: string; storyId?: string; title: string; localOnly?: boolean; diff?: string; stat?: string; url?: string; number?: number; branch?: string; sourceRepo?: string; workspace?: string; baseBranch?: string; runnerMode?: string; qaReport?: QaReport }
export interface RunOptions { revisionOf?: string; comment?: string; story?: Story }
export type ReviewDecision = 'approve' | 'changes'

let sessionToken: string | null = null

async function ensureSessionToken(): Promise<string> {
  if (sessionToken) return sessionToken
  const response = await fetch(`${baseUrl}/auth/session`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) })
  if (!response.ok) throw new Error(`Session request failed (${response.status})`)
  const data = await response.json() as { token: string }
  sessionToken = data.token
  return sessionToken
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await ensureSessionToken()
  const response = await fetch(`${baseUrl}${path}`, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...init?.headers } })
  if (response.status === 401) {
    sessionToken = null
    const retryToken = await ensureSessionToken()
    const retry = await fetch(`${baseUrl}${path}`, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${retryToken}`, ...init?.headers } })
    if (!retry.ok) throw new Error(`API request failed (${retry.status})`)
    return retry.json() as Promise<T>
  }
  if (!response.ok) {
    const detail = await response.json().then((body: { error?: unknown }) => (typeof body.error === 'string' ? body.error : ''), () => '')
    throw new Error(detail || `API request failed (${response.status})`)
  }
  return response.json() as Promise<T>
}

export async function getStories(): Promise<Story[]> {
  return baseUrl ? request<Story[]>('/stories') : STORIES
}

const customStories = new Map<string, Story>()

export async function startRun(storyId: string, options?: RunOptions): Promise<{ id: string }> {
  if (options?.story) customStories.set(storyId, options.story)
  if (baseUrl) return request<{ id: string }>('/runs', { method: 'POST', body: JSON.stringify({ storyId, revisionOf: options?.revisionOf, comment: options?.comment, story: options?.story }) })
  return { id: storyId }
}

export function streamRunEvents(runId: string, onEvent: (event: RunEvent) => void): () => void {
  if (baseUrl) {
    // EventSource cannot set an Authorization header, so the session token travels as a query param instead.
    const tokenParam = sessionToken ? `?token=${encodeURIComponent(sessionToken)}` : ''
    const source = new EventSource(`${baseUrl}/runs/${encodeURIComponent(runId)}/events${tokenParam}`)
    const handle = (event: MessageEvent<string>) => {
      try {
        const payload = JSON.parse(event.data) as RunEvent
        onEvent(payload)
        if (payload.type === 'complete' || payload.type === 'stopped' || payload.type === 'failed') source.close()
      } catch { /* Ignore malformed event payloads. */ }
    }
    source.onmessage = handle
    for (const name of ['stage-start', 'stage-log', 'stage-done', 'complete', 'stopped', 'failed', 'qa']) source.addEventListener(name, ((event: MessageEvent<string>) => {
      try {
        const payload = JSON.parse(event.data) as RunEvent
        onEvent(payload)
        if (payload.type === 'complete' || payload.type === 'stopped' || payload.type === 'failed') source.close()
      } catch { /* Ignore malformed event payloads. */ }
    }) as EventListener)
    return () => source.close()
  }

  let cancelled = false
  const timers: number[] = []
  const emitLater = (event: RunEvent, delay: number) => timers.push(window.setTimeout(() => { if (!cancelled) onEvent(event) }, delay))
  const stages = STAGES_BY_STORY[runId] ?? STAGES
  let elapsed = 700
  stages.forEach((stage, index) => {
    emitLater({ type: 'stage-start', stage: index, agent: stage.agent }, elapsed)
    stage.log.forEach((message, line) => emitLater({ type: 'stage-log', stage: index, message, tokens: 380 + Math.floor(Math.random() * 260) }, elapsed + 450 + line * 650))
    const duration = 450 + stage.log.length * 650 + 350
    emitLater({ type: 'stage-done', stage: index, agent: stage.agent }, elapsed + duration)
    elapsed += duration + 150
  })
  emitLater({ type: 'complete', stage: stages.length - 1 }, elapsed + 200)
  return () => { cancelled = true; timers.forEach(window.clearTimeout) }
}

export async function stopRun(runId: string): Promise<void> {
  if (baseUrl && runId) await request<{ status: string }>(`/runs/${encodeURIComponent(runId)}/stop`, { method: 'POST' })
}

export async function getPullRequest(runId: string): Promise<PullRequest> {
  if (baseUrl) return request<PullRequest>(`/runs/${encodeURIComponent(runId)}/pull-request`)
  const story = customStories.get(runId) ?? STORIES.find(item => item.id === runId) ?? STORIES[0]
  return { id: `mock-pr-${runId}`, runId, storyId: story.id, title: `${story.id} ${story.title.replace(/^Fix: /, 'Fix ').slice(0, 60)}` }
}

export async function submitReview(prId: string, decision: ReviewDecision): Promise<{ message: string }> {
  if (baseUrl) return request<{ message: string }>(`/pull-requests/${encodeURIComponent(prId)}/reviews`, { method: 'POST', body: JSON.stringify({ decision }) })
  return { message: decision === 'approve' ? 'Approved by a human reviewer (demo). Merge stays with your team.' : 'Changes requested (demo). The agent would revise this branch and push a new commit.' }
}

export { MOCK_PULL_REQUEST }
