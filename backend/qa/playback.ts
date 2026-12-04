import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { AttackResult, LoadResult, QaLiveEvent, QaReport, QaTarget } from '../../src/data/qa.ts'
import { QA_DIR } from './environment.ts'
import { buildPlan } from './run-qa.ts'
import { STORIES } from '../../src/data/mock.ts'

// Plays back a recorded end-to-end run (developer narration, QA measurements, the real PR it opened)
// on a compressed clock, so the console shows the full flow in about 90 seconds with real data.
export type PlaybackEvent = { type: 'stage-start' | 'stage-log' | 'stage-done' | 'qa'; stage: number; agent?: string; message?: string; tokens?: number; qa?: QaLiveEvent }
export interface RecordedPr { url: string; number: number; branch: string; diff: string; stat: string; sourceRepo: string; workspace: string; baseBranch: string; qaReport: QaReport }
export interface Playback { timeline: { at: number; event: PlaybackEvent }[]; durationMs: number; pr: RecordedPr; patchFile: string; patchAt: number; finalizeAt: number }
export interface PlaybackOptions { branch?: string; liveGit?: boolean }

const DIR = join(QA_DIR, 'playback')
const slug = (storyId: string) => storyId.toLowerCase().replace(/[^a-z0-9]+/g, '-')

export function playbackAvailable(storyId: string): boolean {
  return process.env.PLAYBACK !== 'off' && existsSync(join(DIR, `${slug(storyId)}-run.json`)) && existsSync(join(DIR, `${slug(storyId)}-narration.json`))
}

function seeded(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

export function buildPlayback(storyId: string, options: PlaybackOptions = {}): Playback {
  const pr = JSON.parse(readFileSync(join(DIR, `${slug(storyId)}-run.json`), 'utf8')) as RecordedPr
  const narration = JSON.parse(readFileSync(join(DIR, `${slug(storyId)}-narration.json`), 'utf8')) as string[]
  const story = STORIES.find(item => item.id === storyId)
  if (options.branch) pr.branch = options.branch
  const report: QaReport = { ...pr.qaReport, branch: pr.branch, generatedAt: new Date().toISOString(), plan: story ? buildPlan(story) : pr.qaReport.plan }
  pr.qaReport = report
  const liveGit = options.liveGit === true
  let patchAt = 0
  const timeline: { at: number; event: PlaybackEvent }[] = []
  const random = seeded(214)
  const at = (ms: number, event: PlaybackEvent) => timeline.push({ at: Math.round(ms), event })
  const qa = (ms: number, event: QaLiveEvent) => at(ms, { type: 'qa', stage: 4, qa: event })
  const activity = (ms: number, message: string, stageLog = false) => {
    qa(ms, { kind: 'activity', message })
    if (stageLog) at(ms, { type: 'stage-log', stage: 4, message })
  }
  const baseRef = report.baseRef
  const baselineCommit = report.baseline?.commit.slice(0, 7) ?? 'main'

  const attackHits = (start: number, target: QaTarget, result: AttackResult, spreadMs: number, hangMs: number) => {
    const statuses = [...Array(result.ok).fill(200), ...Array(result.rejected429).fill(429), ...Array(result.serverErrors).fill(500), ...Array(result.other).fill(400)]
    const order = statuses.map((status, index) => ({ status, index, key: random() })).sort((a, b) => a.key - b.key)
    order.forEach((hit, slot) => {
      const delay = hit.status >= 500 ? hangMs + random() * 1200 : (slot / order.length) * spreadMs + random() * 300
      qa(start + delay, { kind: 'attack-hit', target, index: slot, status: hit.status })
    })
    return start + Math.max(spreadMs, hangMs + 1300)
  }
  const loadCurve = (start: number, target: QaTarget, result: LoadResult, durationMs: number) => {
    const ticks = Math.round(durationMs / 400)
    for (let i = 1; i <= ticks; i++) {
      const frac = Math.min(1, (i / ticks) ** (target === 'main' ? 0.7 : 1) + (random() - 0.5) * 0.01)
      const done = Math.min(result.total, Math.round(result.total * frac))
      const ok = target === 'main' ? Math.min(result.ok, done) : Math.round(done * (result.ok / result.total))
      const p95 = Math.round(result.p95 * (target === 'main' ? 1 : 0.7 + 0.3 * frac))
      qa(start + i * 400, { kind: 'load-progress', target, progress: { done, total: result.total, ok, errors: done - ok, p95, rps: Math.round(result.rps * (0.9 + random() * 0.2)) } })
    }
    return start + ticks * 400 + 200
  }

  // Stages 0-3: workspace, planning, repo context, developer narration.
  if (!liveGit) {
    at(0, { type: 'stage-start', stage: 0, agent: 'planner', message: `Launching the Netsmartz Agent against ${pr.sourceRepo}.` })
    at(300, { type: 'stage-log', stage: 0, message: `Syncing local clone with ${baseRef}...` })
    at(900, { type: 'stage-log', stage: 0, message: `Created branch ${pr.branch} from ${baseRef}.` })
  }
  qa(400, { kind: 'plan', plan: report.plan, storyId })
  qa(600, { kind: 'phase', phase: 'baseline', status: 'running' })
  activity(700, 'Provisioning an isolated environment: Postgres 15 + pgvector and Redis 7 in Docker.')
  const stages: [number, 'planner' | 'coder'][] = [[0, 'planner'], [1, 'planner'], [2, 'coder']]
  stages.forEach(([stage, agent]) => {
    if (stage > 0) at(stage * 4000, { type: 'stage-start', stage, agent })
    at(stage * 4000 + 3800, { type: 'stage-done', stage, agent })
  })
  const codeStart = 12_000
  at(codeStart, { type: 'stage-start', stage: 3, agent: 'coder' })
  const codeDuration = 38_000
  const weights = narration.map(line => (line.startsWith('[tool]') ? 0.5 : 1.4))
  const unit = codeDuration / weights.reduce((sum, w) => sum + w, 0)
  let cursor = codeStart + 600
  narration.forEach((line, i) => {
    if (!patchAt && /^\[tool\] (Write|Edit|MultiEdit)/.test(line)) patchAt = Math.round(cursor)
    at(cursor, { type: 'stage-log', stage: 3, message: line, tokens: line.startsWith('[tool]') ? 180 + Math.round(random() * 220) : 420 + Math.round(random() * 640) })
    cursor += weights[i] * unit
  })
  const codeEnd = codeStart + codeDuration + 1200
  at(codeEnd, { type: 'stage-done', stage: 3, agent: 'coder' })

  // Baseline on main runs while the developer agent works.
  const base = report.baseline
  activity(2500, `Checking out ${baseRef} (${baselineCommit}) to reproduce the defect while the developer agent works.`)
  if (base?.attack && base.load) {
    qa(3500, { kind: 'phase', phase: 'attack', target: 'main', status: 'running' })
    activity(3500, '[main] concurrency attack: 50 simultaneous chat requests from one user...')
    const attackDone = attackHits(3700, 'main', base.attack, 2500, 8500)
    qa(attackDone, { kind: 'attack', target: 'main', result: base.attack })
    qa(attackDone, { kind: 'phase', phase: 'attack', target: 'main', status: 'failed' })
    activity(attackDone, `[main] LLM calls ${base.attack.llmCalls} (allowed ${base.attack.allowed}) · 200 OK ${base.attack.ok} · 429 ${base.attack.rejected429} · 5xx ${base.attack.serverErrors} · usage ${base.attack.finalUsage ?? 'n/a'}`)
    qa(attackDone + 600, { kind: 'phase', phase: 'load', target: 'main', status: 'running' })
    activity(attackDone + 600, `[main] load test: ${base.load.total.toLocaleString()} requests at ${base.load.concurrency} concurrent users...`)
    const loadDone = loadCurve(attackDone + 600, 'main', base.load, 12_000)
    qa(loadDone, { kind: 'load', target: 'main', result: base.load })
    qa(loadDone, { kind: 'phase', phase: 'load', target: 'main', status: 'failed' })
    activity(loadDone, `[main] ${base.load.ok.toLocaleString()} ok · errors ${(base.load.errorRate * 100).toFixed(2)}% · p95 ${base.load.p95} ms · p99 ${base.load.p99} ms · ${base.load.rps} req/s`)
    qa(loadDone + 400, { kind: 'phase', phase: 'baseline', status: 'failed' })
    activity(loadDone + 400, `Defect reproduced on ${baseRef}. Waiting for the developer agent's fix.`)
  }

  // Stage 4: the QA Agent tests the branch.
  let t = codeEnd + 300
  at(t, { type: 'stage-start', stage: 4, agent: 'tester' })
  qa(t, { kind: 'attempt', attempt: 1 })
  activity(t, `QA Agent picked up ${storyId} on ${pr.branch} (attempt 1).`, true)
  report.plan.forEach((item, i) => at(t + 100 + i * 120, { type: 'stage-log', stage: 4, message: `plan ${item.id}: ${item.check}` }))
  t += 1200
  qa(t, { kind: 'phase', phase: 'pytest', status: 'running' })
  activity(t, 'Running the pytest suite on this branch...', true)
  const functional = report.functional
  if (functional) {
    functional.cases.forEach((test, i) => qa(t + 900 + i * 380 + random() * 150, { kind: 'test', test }))
    t += 900 + functional.cases.length * 380 + 400
    const { output: _output, ...summary } = functional
    qa(t, { kind: 'pytest', result: summary })
    qa(t, { kind: 'phase', phase: 'pytest', status: functional.failed ? 'failed' : 'passed' })
    activity(t, `pytest: ${functional.passed} passed, ${functional.failed} failed, ${functional.skipped} skipped in ${functional.seconds}s`, true)
  }
  t += 1500
  if (report.attack && report.load) {
    qa(t, { kind: 'phase', phase: 'attack', target: 'branch', status: 'running' })
    activity(t, '[branch] concurrency attack: 50 simultaneous chat requests from one user...', true)
    t = attackHits(t + 200, 'branch', report.attack, 1600, 0)
    qa(t, { kind: 'attack', target: 'branch', result: report.attack })
    qa(t, { kind: 'phase', phase: 'attack', target: 'branch', status: 'passed' })
    activity(t, `[branch] LLM calls ${report.attack.llmCalls} (allowed ${report.attack.allowed}) · 200 OK ${report.attack.ok} · 429 ${report.attack.rejected429} · 5xx ${report.attack.serverErrors} · usage ${report.attack.finalUsage ?? 'n/a'}`, true)
    t += 600
    qa(t, { kind: 'phase', phase: 'load', target: 'branch', status: 'running' })
    activity(t, `[branch] load test: ${report.load.total.toLocaleString()} requests at ${report.load.concurrency} concurrent users...`, true)
    t = loadCurve(t, 'branch', report.load, 15_000)
    qa(t, { kind: 'load', target: 'branch', result: report.load })
    qa(t, { kind: 'phase', phase: 'load', target: 'branch', status: 'passed' })
    activity(t, `[branch] ${report.load.ok.toLocaleString()} ok · errors ${(report.load.errorRate * 100).toFixed(2)}% · p95 ${report.load.p95} ms · p99 ${report.load.p99} ms · ${report.load.rps} req/s`, true)
  }
  t += 600
  qa(t, { kind: 'verdict', verdict: report.verdict, findings: report.findings })
  activity(t, `QA verdict: ${report.verdict}.`, true)
  at(t + 300, { type: 'stage-done', stage: 4, agent: 'tester' })

  // Stage 5: push and open the pull request.
  t += 500
  at(t, { type: 'stage-start', stage: 5, agent: 'reviewer' })
  const finalizeAt = t + 300
  if (!liveGit) {
    at(t + 500, { type: 'stage-log', stage: 5, message: 'Committed changes to the branch.' })
    at(t + 1700, { type: 'stage-log', stage: 5, message: `Pushed ${pr.branch} to origin.` })
    at(t + 2900, { type: 'stage-log', stage: 5, message: `Opened pull request #${pr.number}: ${pr.url}` })
    at(t + 3600, { type: 'stage-log', stage: 5, message: `QA Agent posted its report on pull request #${pr.number}.` })
    at(t + 4000, { type: 'stage-done', stage: 5, agent: 'reviewer' })
  }

  timeline.sort((a, b) => a.at - b.at)
  return { timeline, durationMs: t + 4300, pr, patchFile: join(DIR, `${slug(storyId)}.patch`), patchAt: patchAt || codeEnd - 2000, finalizeAt }
}
