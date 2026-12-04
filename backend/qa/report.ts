import type { AttackResult, Baseline, LoadResult, PlanItem, QaReport, QaStep } from '../../src/data/qa.ts'

export type { Baseline, PlanItem, QaReport, QaStep }

export const LOAD_TOTAL = 10_000
export const LOAD_CONCURRENCY = 200
export const MAX_ERROR_RATE = 0.01
export const MAX_P95_MS = 1500

export function attackFindings(attack: AttackResult): string[] {
  const findings: string[] = []
  if (attack.llmCalls > attack.allowed) findings.push(`Quota attack: the agent (LLM) was invoked ${attack.llmCalls} times for a quota that allows ${attack.allowed} requests.`)
  if (attack.ok < attack.allowed) findings.push(`Quota attack: only ${attack.ok} of ${attack.allowed} requests that fit the quota succeeded (valid requests were rejected).`)
  if (attack.ok > attack.allowed) findings.push(`Quota attack: ${attack.ok} requests succeeded but only ${attack.allowed} fit the quota.`)
  if (attack.serverErrors > 0) findings.push(`Quota attack: ${attack.serverErrors} of ${attack.concurrent} requests failed with HTTP 5xx or no response; over-quota requests must return 429.`)
  if (attack.other > 0) findings.push(`Quota attack: ${attack.other} requests returned an unexpected 4xx status instead of 200 or 429.`)
  if (attack.finalUsage !== null && attack.finalUsage !== attack.ok * attack.tokensPerRequest) findings.push(`Quota attack: recorded usage is ${attack.finalUsage} tokens but ${attack.ok} successful requests should cost ${attack.ok * attack.tokensPerRequest}.`)
  if (attack.finalUsage === null) findings.push('Quota attack: GET /chat/tokens did not return usage after the attack.')
  return findings
}

export function loadFindings(load: LoadResult): string[] {
  const findings: string[] = []
  if (load.errorRate > MAX_ERROR_RATE) findings.push(`Load test: ${(load.errorRate * 100).toFixed(2)}% of ${load.total} requests to GET /chat/tokens failed (limit ${MAX_ERROR_RATE * 100}%). Failure kinds: ${Object.entries(load.errorKinds).map(([kind, count]) => `${kind} x${count}`).join(', ')}.`)
  if (load.p95 > MAX_P95_MS) findings.push(`Load test: p95 latency was ${load.p95} ms (limit ${MAX_P95_MS} ms).`)
  return findings
}

const fmtPct = (n: number) => `${(n * 100).toFixed(n > 0 && n < 0.001 ? 3 : 2)}%`

function attackRow(label: string, a: AttackResult | null) {
  return a ? `| ${label} | ${a.llmCalls} | ${a.ok} | ${a.rejected429} | ${a.serverErrors} | ${a.finalUsage ?? 'n/a'} |` : `| ${label} | n/a | n/a | n/a | n/a | n/a |`
}

function loadRow(label: string, l: LoadResult | null) {
  return l ? `| ${label} | ${l.ok.toLocaleString()} / ${l.total.toLocaleString()} | ${fmtPct(l.errorRate)} | ${l.p50} | ${l.p95} | ${l.p99} | ${l.rps} |` : `| ${label} | n/a | n/a | n/a | n/a | n/a | n/a |`
}

export function toMarkdown(report: QaReport): string {
  const icon = (status: 'passed' | 'failed') => (status === 'passed' ? 'PASS' : 'FAIL')
  const lines: string[] = []
  lines.push(`## QA Agent report: **${report.verdict}**`)
  lines.push('')
  lines.push(`Story **${report.storyId}** · branch \`${report.branch}\` · QA attempt ${report.attempt} · ${report.durationSeconds}s`)
  lines.push('')
  lines.push('| Check | Result | Summary |')
  lines.push('|---|---|---|')
  for (const step of report.steps) lines.push(`| ${step.title} | ${icon(step.status)} | ${step.summary} |`)
  lines.push('')
  if (report.attack) {
    const a = report.attack
    lines.push(`### Concurrency attack: ${a.concurrent} simultaneous chat requests, one user, quota ${a.tokenLimit} tokens (${a.allowed} requests fit)`)
    lines.push('')
    lines.push('| Build | LLM calls | 200 OK | 429 | 5xx / dropped | Tokens recorded |')
    lines.push('|---|---|---|---|---|---|')
    if (report.baseline) lines.push(attackRow(`\`${report.baseRef}\` (before)`, report.baseline.attack))
    lines.push(attackRow('this branch', a))
    lines.push('')
  }
  if (report.load) {
    lines.push(`### Load test: ${LOAD_TOTAL.toLocaleString()} requests to \`GET /chat/tokens\` at ${LOAD_CONCURRENCY} concurrent users`)
    lines.push('')
    lines.push('| Build | Succeeded | Error rate | p50 ms | p95 ms | p99 ms | req/s |')
    lines.push('|---|---|---|---|---|---|---|')
    if (report.baseline) lines.push(loadRow(`\`${report.baseRef}\` (before)`, report.baseline.load))
    lines.push(loadRow('this branch', report.load))
    lines.push('')
    lines.push(`Thresholds: error rate under ${MAX_ERROR_RATE * 100}%, p95 under ${MAX_P95_MS} ms.`)
    lines.push('')
  }
  if (report.functional) {
    const f = report.functional
    lines.push(`### Functional tests (pytest): ${f.passed} passed, ${f.failed} failed, ${f.skipped} skipped`)
    lines.push('')
    for (const c of f.cases) lines.push(`- ${c.status === 'passed' ? 'PASS' : c.status === 'skipped' ? 'SKIP' : 'FAIL'} \`${c.file}::${c.name}\`${c.message ? `: ${c.message}` : ''}`)
    lines.push('')
  }
  lines.push('### Test plan')
  lines.push('')
  for (const item of report.plan) lines.push(`- **${item.id}** ${item.check} _(covers: ${item.covers})_`)
  lines.push('')
  if (report.findings.length) {
    lines.push('### Findings')
    lines.push('')
    for (const finding of report.findings) lines.push(`- ${finding}`)
    lines.push('')
  }
  lines.push('<details><summary>How this was measured</summary>')
  lines.push('')
  for (const note of report.harnessNotes) lines.push(`- ${note}`)
  if (report.baseline) lines.push(`- Baseline measured on \`${report.baseRef}\` at commit \`${report.baseline.commit.slice(0, 7)}\` (${report.baseline.measuredAt}).`)
  lines.push('')
  lines.push('</details>')
  lines.push('')
  lines.push('_Generated by the Netsmartz QA Agent. It can comment; it cannot approve or merge._')
  return lines.join('\n')
}
