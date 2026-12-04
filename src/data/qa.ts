export interface AttackResult {
  concurrent: number; tokensPerRequest: number; tokenLimit: number; allowed: number
  llmCalls: number; ok: number; rejected429: number; serverErrors: number; other: number; finalUsage: number | null
}
export interface LoadResult {
  total: number; concurrency: number; ok: number; errors: number; errorRate: number
  p50: number; p95: number; p99: number; max: number; rps: number; seconds: number
  errorKinds: Record<string, number>
}
export interface TestCase { name: string; file: string; status: 'passed' | 'failed' | 'skipped'; message?: string }
export interface PytestResult { passed: number; failed: number; skipped: number; cases: TestCase[]; seconds: number; output: string }
export interface PlanItem { id: string; check: string; covers: string }
export interface QaStep { key: string; title: string; status: 'passed' | 'failed'; summary: string }
export interface Baseline { commit: string; measuredAt: string; attack: AttackResult | null; load: LoadResult | null; error?: string }

export type QaTarget = 'main' | 'branch'
export type QaPhase = 'baseline' | 'pytest' | 'attack' | 'load' | 'verdict'
export type QaPhaseStatus = 'pending' | 'running' | 'passed' | 'failed'
export interface LoadProgress { done: number; total: number; ok: number; errors: number; p95: number; rps: number }

// Streamed over the run's event stream so the console can draw the QA Agent's work as it happens.
export type QaLiveEvent =
  | { kind: 'plan'; plan: PlanItem[]; storyId: string }
  | { kind: 'activity'; message: string }
  | { kind: 'attempt'; attempt: number }
  | { kind: 'phase'; phase: QaPhase; target?: QaTarget; status: QaPhaseStatus }
  | { kind: 'attack-hit'; target: QaTarget; index: number; status: number }
  | { kind: 'attack'; target: QaTarget; result: AttackResult }
  | { kind: 'load-progress'; target: QaTarget; progress: LoadProgress }
  | { kind: 'load'; target: QaTarget; result: LoadResult }
  | { kind: 'test'; test: TestCase }
  | { kind: 'pytest'; result: Omit<PytestResult, 'output'> }
  | { kind: 'verdict'; verdict: 'PASS' | 'FAIL'; findings: string[] }

export interface QaReport {
  verdict: 'PASS' | 'FAIL'
  storyId: string
  branch: string
  baseRef: string
  attempt: number
  generatedAt: string
  durationSeconds: number
  plan: PlanItem[]
  steps: QaStep[]
  functional: PytestResult | null
  attack: AttackResult | null
  load: LoadResult | null
  baseline: Baseline | null
  findings: string[]
  harnessNotes: string[]
  commentUrl?: string
}
