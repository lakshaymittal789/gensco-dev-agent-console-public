import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Story } from '../../src/data/mock.ts'
import type { QaLiveEvent, QaTarget } from '../../src/data/qa.ts'
import { ensureInfrastructure, resetData, startApp } from './environment.ts'
import { createUser, loadTest, quotaAttack, runPytest, type AttackResult, type LoadResult } from './probes.ts'
import { attackFindings, loadFindings, LOAD_CONCURRENCY, LOAD_TOTAL, MAX_ERROR_RATE, MAX_P95_MS, type Baseline, type PlanItem, type QaReport, type QaStep } from './report.ts'

const BASELINE_PORT = 18911
const BRANCH_PORT = 18912
const CACHE_DIR = join(tmpdir(), 'netsmartz-qa-baseline')

export interface QaSink { log: (message: string) => void; qa: (event: QaLiveEvent) => void }
export interface QaRunInput { workspaceDir: string; story: Story; branch: string; baseRef: string; attempt: number; sink: QaSink; isStopped: () => boolean; baseline: Promise<Baseline> }

function git(args: string[], cwd: string): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

export function buildPlan(story: Story): PlanItem[] {
  return [
    { id: 'T1', check: 'Reproduce the defect on main: same attack and load test, before any fix exists.', covers: story.id },
    { id: 'T2', check: 'Run the full pytest suite (existing tests plus the new ones) against real Postgres and Redis.', covers: 'AC6, regression' },
    { id: 'T3', check: '50 simultaneous POST /chat requests from one user whose quota fits exactly 10. Count LLM calls and status codes.', covers: 'AC1, AC2' },
    { id: 'T4', check: 'Over-quota requests must come back as 429, never 5xx; recorded usage must equal successful requests x cost.', covers: 'AC1, AC2, AC3' },
    { id: 'T5', check: `${LOAD_TOTAL.toLocaleString()} GET /chat/tokens requests at ${LOAD_CONCURRENCY} concurrent users: errors < ${MAX_ERROR_RATE * 100}%, p95 < ${MAX_P95_MS} ms.`, covers: 'AC4, AC5' },
    { id: 'T6', check: 'Compare branch against main and issue a verdict. On FAIL, hand the findings back to the developer agent.', covers: 'gate' },
  ]
}

async function measure(cwd: string, port: number, target: QaTarget, sink: QaSink, say: (m: string) => void, isStopped: () => boolean): Promise<{ attack: AttackResult; load: LoadResult }> {
  resetData()
  const app = await startApp(cwd, port)
  try {
    sink.qa({ kind: 'phase', phase: 'attack', target, status: 'running' })
    say(`[${target}] concurrency attack: 50 simultaneous chat requests from one user...`)
    const attack = await quotaAttack(app.url, `qa_attack_${Date.now()}`, (index, status) => sink.qa({ kind: 'attack-hit', target, index, status }))
    sink.qa({ kind: 'attack', target, result: attack })
    sink.qa({ kind: 'phase', phase: 'attack', target, status: attackFindings(attack).length ? 'failed' : 'passed' })
    say(`[${target}] LLM calls ${attack.llmCalls} (allowed ${attack.allowed}) · 200 OK ${attack.ok} · 429 ${attack.rejected429} · 5xx ${attack.serverErrors} · usage ${attack.finalUsage ?? 'n/a'}`)
    const token = await createUser(app.url, `qa_load_${Date.now()}`, 1_000_000_000)
    sink.qa({ kind: 'phase', phase: 'load', target, status: 'running' })
    say(`[${target}] load test: ${LOAD_TOTAL.toLocaleString()} requests at ${LOAD_CONCURRENCY} concurrent users...`)
    const load = await loadTest(app.url, token, LOAD_TOTAL, LOAD_CONCURRENCY, progress => sink.qa({ kind: 'load-progress', target, progress }), isStopped)
    sink.qa({ kind: 'load', target, result: load })
    sink.qa({ kind: 'phase', phase: 'load', target, status: loadFindings(load).length ? 'failed' : 'passed' })
    say(`[${target}] ${load.ok.toLocaleString()} ok · errors ${(load.errorRate * 100).toFixed(2)}% · p95 ${load.p95} ms · p99 ${load.p99} ms · ${load.rps} req/s`)
    return { attack, load }
  } finally { app.stop() }
}

// Reproduces the defect on the base branch. Started alongside the developer agent, so it costs no wall-clock time.
export async function measureBaseline(workspaceDir: string, baseRef: string, sink: QaSink, isStopped: () => boolean): Promise<Baseline> {
  const say = (message: string) => sink.qa({ kind: 'activity', message })
  const commit = git(['rev-parse', baseRef], workspaceDir)
  const cacheFile = join(CACHE_DIR, `${commit}.json`)
  const dir = join(tmpdir(), `netsmartz-qa-base-${commit.slice(0, 7)}-${Date.now()}`)
  sink.qa({ kind: 'phase', phase: 'baseline', status: 'running' })
  try {
    say('Provisioning an isolated environment: Postgres 15 + pgvector and Redis 7 in Docker.')
    await ensureInfrastructure()
    say(`Checking out ${baseRef} (${commit.slice(0, 7)}) to reproduce the defect while the developer agent works.`)
    git(['worktree', 'add', '--detach', dir, commit], workspaceDir)
    const { attack, load } = await measure(dir, BASELINE_PORT, 'main', sink, say, isStopped)
    const baseline: Baseline = { commit, measuredAt: new Date().toISOString(), attack, load }
    if (isStopped()) return baseline
    mkdirSync(CACHE_DIR, { recursive: true })
    writeFileSync(cacheFile, JSON.stringify(baseline))
    const reproduced = attackFindings(attack).length > 0 || loadFindings(load).length > 0
    sink.qa({ kind: 'phase', phase: 'baseline', status: reproduced ? 'failed' : 'passed' })
    say(reproduced ? `Defect reproduced on ${baseRef}. Waiting for the developer agent's fix.` : `${baseRef} did not show the defect.`)
    return baseline
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (existsSync(cacheFile)) {
      const cached = JSON.parse(readFileSync(cacheFile, 'utf8')) as Baseline
      say(`Live baseline failed (${message}); using the measurement from ${cached.measuredAt}.`)
      if (cached.attack) sink.qa({ kind: 'attack', target: 'main', result: cached.attack })
      if (cached.load) sink.qa({ kind: 'load', target: 'main', result: cached.load })
      sink.qa({ kind: 'phase', phase: 'baseline', status: 'failed' })
      return cached
    }
    sink.qa({ kind: 'phase', phase: 'baseline', status: 'failed' })
    return { commit, measuredAt: new Date().toISOString(), attack: null, load: null, error: message }
  } finally {
    try { git(['worktree', 'remove', '--force', dir], workspaceDir) } catch { rmSync(dir, { recursive: true, force: true }) }
  }
}

export async function runQaAgent(input: QaRunInput): Promise<QaReport> {
  const { workspaceDir, story, sink } = input
  const say = (message: string) => { sink.log(message); sink.qa({ kind: 'activity', message }) }
  const started = performance.now()
  const plan = buildPlan(story)
  const steps: QaStep[] = []
  const findings: string[] = []

  sink.qa({ kind: 'attempt', attempt: input.attempt })
  say(`QA Agent picked up ${story.id} on ${input.branch} (attempt ${input.attempt}).`)
  if (input.attempt === 1) for (const item of plan) sink.log(`plan ${item.id}: ${item.check}`)

  const baseline = await input.baseline
  if (baseline.error) say(`Baseline could not be measured: ${baseline.error}`)
  if (input.isStopped()) throw new Error('stopped')

  sink.qa({ kind: 'phase', phase: 'pytest', status: 'running' })
  say('Running the pytest suite on this branch...')
  await ensureInfrastructure()
  resetData()
  const functional = await runPytest(workspaceDir, test => sink.qa({ kind: 'test', test }))
  const { output: _output, ...functionalSummary } = functional
  sink.qa({ kind: 'pytest', result: functionalSummary })
  say(`pytest: ${functional.passed} passed, ${functional.failed} failed, ${functional.skipped} skipped in ${functional.seconds}s`)
  const functionalOk = functional.failed === 0 && functional.passed > 0
  sink.qa({ kind: 'phase', phase: 'pytest', status: functionalOk ? 'passed' : 'failed' })
  if (!functionalOk) {
    const failed = functional.cases.filter(c => c.status === 'failed')
    findings.push(failed.length
      ? `Pytest: ${failed.length} failing test(s): ${failed.map(c => `${c.file}::${c.name}${c.message ? ` (${c.message})` : ''}`).join('; ')}`
      : `Pytest could not collect or run the suite. Output tail: ${functional.output.trim().split(/\r?\n/).slice(-8).join(' | ')}`)
  }
  steps.push({ key: 'functional', title: 'Functional tests (pytest)', status: functionalOk ? 'passed' : 'failed', summary: `${functional.passed} passed, ${functional.failed} failed, ${functional.skipped} skipped` })
  if (input.isStopped()) throw new Error('stopped')

  let attack: AttackResult | null = null
  let load: LoadResult | null = null
  try {
    const measured = await measure(workspaceDir, BRANCH_PORT, 'branch', sink, say, input.isStopped)
    attack = measured.attack
    load = measured.load
  } catch (error) {
    findings.push(`The branch could not be started for runtime checks: ${error instanceof Error ? error.message : String(error)}`)
  }

  const attackIssues = attack ? attackFindings(attack) : ['Quota attack did not run.']
  findings.push(...(attack ? attackIssues : []))
  steps.push({ key: 'attack', title: 'Concurrency attack (50 parallel requests)', status: attack && !attackIssues.length ? 'passed' : 'failed', summary: attack ? `${attack.llmCalls} LLM calls for ${attack.allowed} allowed · ${attack.ok} OK · ${attack.rejected429} x 429 · ${attack.serverErrors} x 5xx` : 'did not run' })
  steps.push({ key: 'accounting', title: 'Token accounting', status: attack && attack.finalUsage === attack.ok * attack.tokensPerRequest && attack.finalUsage <= attack.tokenLimit ? 'passed' : 'failed', summary: attack ? `${attack.finalUsage ?? 'n/a'} tokens recorded for ${attack.ok} successful requests` : 'did not run' })
  const loadIssues = load ? loadFindings(load) : ['Load test did not run.']
  findings.push(...(load ? loadIssues : []))
  steps.push({ key: 'load', title: `Load test (${LOAD_TOTAL.toLocaleString()} requests)`, status: load && !loadIssues.length ? 'passed' : 'failed', summary: load ? `${(load.errorRate * 100).toFixed(2)}% errors · p95 ${load.p95} ms · ${load.rps} req/s` : 'did not run' })

  const verdict = steps.every(step => step.status === 'passed') ? 'PASS' : 'FAIL'
  sink.qa({ kind: 'verdict', verdict, findings })
  say(`QA verdict: ${verdict}${findings.length ? ` with ${findings.length} finding(s)` : ''}.`)
  for (const finding of findings) sink.log(`finding: ${finding}`)

  return {
    verdict, storyId: story.id, branch: input.branch, baseRef: input.baseRef, attempt: input.attempt,
    generatedAt: new Date().toISOString(), durationSeconds: Math.round((performance.now() - started) / 1000),
    plan, steps, functional, attack, load, baseline, findings,
    harnessNotes: [
      'Ran on this machine against real Postgres 15 (pgvector) and Redis 7 containers, recreated empty before each measurement.',
      'The LLM is replaced by a stub that sleeps 0.4 s and counts invocations, so no model spend; every other code path is the real application.',
      'The per-IP rate limiter is disabled during the attack and load test, because all virtual users share one IP.',
      'The RAG embedding model is stubbed at import because document search is out of scope for this story.',
    ],
  }
}
