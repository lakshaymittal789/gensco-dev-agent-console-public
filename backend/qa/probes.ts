import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { appEnv, pythonPath, QA_DIR, sql } from './environment.ts'
import type { AttackResult, LoadProgress, LoadResult, PytestResult, TestCase } from '../../src/data/qa.ts'

export type { AttackResult, LoadResult, PytestResult, TestCase }

async function post(url: string, body: unknown, token?: string) {
  return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) })
}

export async function createUser(baseUrl: string, username: string, tokenLimit: number): Promise<string> {
  const password = 'Qa-harness-1!'
  const registered = await post(`${baseUrl}/auth/register`, { username, password })
  if (!registered.ok) throw new Error(`register returned ${registered.status}`)
  sql(`UPDATE users SET tokens_limit = ${Math.floor(tokenLimit)} WHERE username = '${username.replace(/'/g, "''")}';`)
  const login = await post(`${baseUrl}/auth/login`, { username, password })
  if (!login.ok) throw new Error(`login returned ${login.status}`)
  return ((await login.json()) as { access_token: string }).access_token
}

async function llmCallCount(baseUrl: string): Promise<number> {
  return ((await (await fetch(`${baseUrl}/__qa/llm-calls`)).json()) as { count: number }).count
}

// One user with a small quota fires a burst of simultaneous chat requests. Every request costs the same,
// so exactly `allowed` of them fit; anything that reaches the LLM beyond that is spend the quota should have blocked.
export async function quotaAttack(baseUrl: string, username: string, onHit?: (index: number, status: number) => void): Promise<AttackResult> {
  const concurrent = 50, tokenLimit = 100
  const message = 'summarize the quarterly revenue report'
  const tokensPerRequest = message.split(' ').length * 2
  const token = await createUser(baseUrl, username, tokenLimit)
  const before = await llmCallCount(baseUrl)
  const statuses = await Promise.all(Array.from({ length: concurrent }, (_, index) =>
    post(`${baseUrl}/chat`, { message, history: [] }, token)
      .then(async response => { await response.arrayBuffer(); return response.status })
      .catch(() => 0)
      .then(status => { onHit?.(index, status); return status })))
  const llmCalls = (await llmCallCount(baseUrl)) - before
  let finalUsage: number | null = null
  try {
    const usage = await fetch(`${baseUrl}/chat/tokens`, { headers: { Authorization: `Bearer ${token}` } })
    if (usage.ok) finalUsage = Number(((await usage.json()) as { used: number }).used)
  } catch { /* reported as unknown */ }
  return {
    concurrent, tokensPerRequest, tokenLimit, allowed: Math.floor(tokenLimit / tokensPerRequest), llmCalls,
    ok: statuses.filter(s => s === 200).length, rejected429: statuses.filter(s => s === 429).length,
    serverErrors: statuses.filter(s => s >= 500 || s === 0).length, other: statuses.filter(s => s !== 200 && s !== 429 && s < 500 && s !== 0).length, finalUsage,
  }
}

const LOAD_TIMEOUT_MS = 10_000

function percentile(sorted: number[], p: number) {
  if (!sorted.length) return 0
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]
}

export async function loadTest(baseUrl: string, token: string, total = 10_000, concurrency = 200, onProgress?: (progress: LoadProgress) => void, shouldStop?: () => boolean): Promise<LoadResult> {
  const latencies: number[] = []
  const errorKinds: Record<string, number> = {}
  let errors = 0, next = 0, done = 0
  const fail = (kind: string) => { errors += 1; errorKinds[kind] = (errorKinds[kind] ?? 0) + 1 }
  const started = performance.now()
  const report = () => {
    if (!onProgress) return
    const sorted = [...latencies].sort((a, b) => a - b)
    onProgress({ done, total, ok: done - errors, errors, p95: Math.round(percentile(sorted, 95)), rps: Math.round(done / Math.max((performance.now() - started) / 1000, 0.001)) })
  }
  const ticker = onProgress ? setInterval(report, 400) : undefined
  const worker = async () => {
    while (next < total && !shouldStop?.()) {
      next += 1
      const t0 = performance.now()
      try {
        const response = await fetch(`${baseUrl}/chat/tokens`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(LOAD_TIMEOUT_MS) })
        await response.arrayBuffer()
        if (!response.ok) fail(`HTTP ${response.status}`)
      } catch (error) {
        const cause = (error as { cause?: { code?: string } }).cause?.code
        fail(error instanceof Error && error.name === 'TimeoutError' ? `timeout (${LOAD_TIMEOUT_MS / 1000}s)` : cause ? `connection ${cause}` : 'network error')
      }
      latencies.push(performance.now() - t0)
      done += 1
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker))
  if (ticker) clearInterval(ticker)
  report()
  const seconds = (performance.now() - started) / 1000
  latencies.sort((a, b) => a - b)
  const round = (n: number) => Math.round(n)
  return {
    total, concurrency, ok: total - errors, errors, errorRate: errors / total,
    p50: round(percentile(latencies, 50)), p95: round(percentile(latencies, 95)), p99: round(percentile(latencies, 99)), max: round(latencies[latencies.length - 1] ?? 0),
    rps: round(total / seconds), seconds: Math.round(seconds * 10) / 10, errorKinds,
  }
}

function parseJunit(xml: string): TestCase[] {
  const cases: TestCase[] = []
  const pattern = /<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g
  for (const match of xml.matchAll(pattern)) {
    const attrs = match[1], inner = match[2] ?? ''
    const attr = (key: string) => attrs.match(new RegExp(`(?:^|\\s)${key}="([^"]*)"`))?.[1] ?? ''
    const failure = inner.match(/<(failure|error)\b[^>]*?message="([^"]*)"/)
    const status = /<(failure|error)\b/.test(inner) ? 'failed' : /<skipped\b/.test(inner) ? 'skipped' : 'passed'
    cases.push({ name: attr('name'), file: attr('classname').replace(/\./g, '/'), status, message: failure?.[2]?.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').slice(0, 300) })
  }
  return cases
}

const VERBOSE_RESULT = /^(\S+?)\.py::(\S+)\s+(PASSED|FAILED|ERROR|SKIPPED)\b/

export function runPytest(cwd: string, onCase?: (test: TestCase) => void): Promise<PytestResult> {
  const dir = mkdtempSync(join(tmpdir(), 'qa-junit-'))
  const junit = join(dir, 'junit.xml')
  const started = performance.now()
  return new Promise(resolve => {
    const env = { ...appEnv(), PYTHONPATH: [QA_DIR, process.env.PYTHONPATH].filter(Boolean).join(delimiter) }
    const child = spawn(pythonPath(), ['-m', 'pytest', 'tests', '-v', '-p', 'no:cacheprovider', '-p', 'qa_stubs', `--junitxml=${junit}`], { cwd, env, windowsHide: true })
    let output = ''
    let pending = ''
    child.stdout?.setEncoding('utf8').on('data', (chunk: string) => {
      output = (output + chunk).slice(-8000)
      pending += chunk
      const lines = pending.split(/\r?\n/)
      pending = lines.pop() ?? ''
      for (const line of lines) {
        const match = line.match(VERBOSE_RESULT)
        if (match && onCase) onCase({ file: match[1], name: match[2], status: match[3] === 'PASSED' ? 'passed' : match[3] === 'SKIPPED' ? 'skipped' : 'failed' })
      }
    })
    child.stderr?.setEncoding('utf8').on('data', (chunk: string) => { output = (output + chunk).slice(-8000) })
    const timer = setTimeout(() => child.kill(), 240_000)
    child.on('close', () => {
      clearTimeout(timer)
      let cases: TestCase[] = []
      try { cases = parseJunit(readFileSync(junit, 'utf8')) } catch { /* no report means collection failed */ }
      rmSync(dir, { recursive: true, force: true })
      resolve({ passed: cases.filter(c => c.status === 'passed').length, failed: cases.filter(c => c.status === 'failed').length || (cases.length ? 0 : 1), skipped: cases.filter(c => c.status === 'skipped').length, cases, seconds: Math.round((performance.now() - started) / 100) / 10, output })
    })
  })
}
