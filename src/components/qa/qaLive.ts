import type { AttackResult, LoadProgress, LoadResult, PlanItem, PytestResult, QaLiveEvent, QaPhaseStatus, QaReport, QaTarget, TestCase } from '../../data/qa'

export const ATTACK_SIZE = 50

export interface SideState {
  hits: number[]
  attack?: AttackResult
  progress?: LoadProgress
  load?: LoadResult
  attackPhase: QaPhaseStatus
  loadPhase: QaPhaseStatus
}

export interface QaLiveState {
  started: boolean
  storyId?: string
  plan: PlanItem[]
  activity: { id: number; message: string }[]
  attempt: number
  baselinePhase: QaPhaseStatus
  pytestPhase: QaPhaseStatus
  main: SideState
  branch: SideState
  tests: TestCase[]
  pytest?: Omit<PytestResult, 'output'>
  verdict?: 'PASS' | 'FAIL'
  findings: string[]
}

const emptySide = (): SideState => ({ hits: [], attackPhase: 'pending', loadPhase: 'pending' })

export const initialQaLive = (): QaLiveState => ({
  started: false, plan: [], activity: [], attempt: 1, baselinePhase: 'pending', pytestPhase: 'pending',
  main: emptySide(), branch: emptySide(), tests: [], findings: [],
})

let activityId = 0
const updateSide = (state: QaLiveState, target: QaTarget, patch: Partial<SideState>): QaLiveState => ({ ...state, [target]: { ...state[target], ...patch } })

export function applyQaEvent(state: QaLiveState, event: QaLiveEvent | 'reset'): QaLiveState {
  if (event === 'reset') return initialQaLive()
  switch (event.kind) {
    case 'plan': return { ...state, started: true, plan: event.plan, storyId: event.storyId }
    case 'activity': return { ...state, started: true, activity: [...state.activity, { id: ++activityId, message: event.message }].slice(-7) }
    case 'attempt':
      return event.attempt === state.attempt ? state : { ...state, attempt: event.attempt, branch: emptySide(), tests: [], pytest: undefined, pytestPhase: 'pending', verdict: undefined, findings: [] }
    case 'phase':
      if (event.phase === 'baseline') return { ...state, baselinePhase: event.status }
      if (event.phase === 'pytest') return { ...state, pytestPhase: event.status }
      if (event.phase === 'attack' && event.target) return updateSide(state, event.target, { attackPhase: event.status, ...(event.status === 'running' ? { hits: [], attack: undefined } : {}) })
      if (event.phase === 'load' && event.target) return updateSide(state, event.target, { loadPhase: event.status, ...(event.status === 'running' ? { progress: undefined, load: undefined } : {}) })
      return state
    case 'attack-hit': {
      const hits = [...state[event.target].hits]
      hits[event.index] = event.status
      return updateSide(state, event.target, { hits })
    }
    case 'attack': return updateSide(state, event.target, { attack: event.result, hits: state[event.target].hits.length ? state[event.target].hits : [] })
    case 'load-progress': return updateSide(state, event.target, { progress: event.progress })
    case 'load': return updateSide(state, event.target, { load: event.result, progress: { done: event.result.total, total: event.result.total, ok: event.result.ok, errors: event.result.errors, p95: event.result.p95, rps: event.result.rps } })
    case 'test': return { ...state, tests: [...state.tests.filter(t => !(t.file === event.test.file && t.name === event.test.name)), event.test] }
    case 'pytest': return { ...state, pytest: event.result, tests: event.result.cases.length ? event.result.cases : state.tests }
    case 'verdict': return { ...state, verdict: event.verdict, findings: event.findings }
  }
}

function sideFromResults(attack: AttackResult | null | undefined, load: LoadResult | null | undefined, passed: boolean | null): SideState {
  const status: QaPhaseStatus = passed === null ? 'passed' : passed ? 'passed' : 'failed'
  return {
    hits: [], attack: attack ?? undefined, load: load ?? undefined,
    progress: load ? { done: load.total, total: load.total, ok: load.ok, errors: load.errors, p95: load.p95, rps: load.rps } : undefined,
    attackPhase: attack ? status : 'pending', loadPhase: load ? status : 'pending',
  }
}

// Rebuilds the panel from a finished report, e.g. after a page reload when the live events are gone.
export function qaLiveFromReport(report: QaReport): QaLiveState {
  const stepPassed = (key: string) => report.steps.find(step => step.key === key)?.status === 'passed'
  return {
    started: true, storyId: report.storyId, plan: report.plan, activity: [], attempt: report.attempt,
    baselinePhase: report.baseline?.attack ? 'failed' : 'pending', pytestPhase: stepPassed('functional') ? 'passed' : 'failed',
    main: sideFromResults(report.baseline?.attack, report.baseline?.load, false),
    branch: { ...sideFromResults(report.attack, report.load, null), attackPhase: report.attack ? (stepPassed('attack') ? 'passed' : 'failed') : 'pending', loadPhase: report.load ? (stepPassed('load') ? 'passed' : 'failed') : 'pending' },
    tests: report.functional?.cases ?? [], pytest: report.functional ?? undefined, verdict: report.verdict, findings: report.findings,
  }
}

export function hitKind(status: number | undefined): 'pending' | 'ok' | 'blocked' | 'error' | 'other' {
  if (status === undefined) return 'pending'
  if (status === 200) return 'ok'
  if (status === 429) return 'blocked'
  if (status === 0 || status >= 500) return 'error'
  return 'other'
}
