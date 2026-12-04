import type { QaPhaseStatus, QaReport } from '../../data/qa'
import { ATTACK_SIZE, hitKind, type QaLiveState, type SideState } from './qaLive'
import './qa-panel.css'

const LOAD_TOTAL = 10_000
const pct = (n: number) => `${(n * 100).toFixed(n > 0 && n < 0.01 ? 2 : 1)}%`

function statusLabel(status: QaPhaseStatus, failedLabel = 'FAIL') {
  return status === 'running' ? 'RUNNING' : status === 'passed' ? 'PASS' : status === 'failed' ? failedLabel : 'QUEUED'
}

function dotsFor(side: SideState): (number | undefined)[] {
  if (side.hits.length || !side.attack) return Array.from({ length: ATTACK_SIZE }, (_, i) => side.hits[i])
  const a = side.attack
  return [...Array(a.ok).fill(200), ...Array(a.rejected429).fill(429), ...Array(a.serverErrors).fill(500), ...Array(a.other).fill(400)]
}

function AttackCard({ side, waiting }: { side: SideState; waiting?: string }) {
  const a = side.attack
  const dots = dotsFor(side)
  const counts = { ok: 0, blocked: 0, error: 0 }
  for (const status of dots) { const kind = hitKind(status); if (kind === 'ok') counts.ok++; else if (kind === 'blocked') counts.blocked++; else if (kind === 'error') counts.error++ }
  const inFlight = side.attackPhase === 'running' && !a ? dots.filter(status => status === undefined).length : 0
  return <div className={`qa-box ${side.attackPhase}`}>
    <div className="qa-box-h"><span>Concurrency attack · 50 requests</span><span className={`qa-pill ${side.attackPhase}`}>{statusLabel(side.attackPhase)}</span></div>
    {waiting && side.attackPhase === 'pending' ? <p className="qa-wait">{waiting}</p> : <>
      <div className={`qa-dots${inFlight ? ' live' : ''}`} aria-label={`${counts.ok} succeeded, ${counts.blocked} blocked with 429, ${counts.error} failed`}>{dots.map((status, i) => <i key={i} className={hitKind(status)} />)}</div>
      {inFlight > 0 && <p className="qa-inflight">{inFlight} request{inFlight === 1 ? '' : 's'} in flight, waiting on the server…</p>}
      <div className="qa-nums">
        <div className={a && a.llmCalls > a.allowed ? 'bad' : a ? 'good' : ''}><b>{a ? a.llmCalls : '…'}</b>LLM calls{a ? ` (${a.allowed} allowed)` : ''}</div>
        <div><b>{counts.ok}</b>200 OK</div>
        <div className={counts.blocked ? 'good' : ''}><b>{counts.blocked}</b>429 blocked</div>
        <div className={counts.error ? 'bad' : ''}><b>{counts.error}</b>5xx / dropped</div>
      </div>
    </>}
  </div>
}

function LoadCard({ side, waiting }: { side: SideState; waiting?: string }) {
  const p = side.progress
  const done = p?.done ?? 0
  const errorRate = p && p.done ? p.errors / p.done : 0
  const kinds = side.load?.errorKinds ?? {}
  const refused = Object.entries(kinds).filter(([kind]) => kind.includes('ECONNREFUSED')).reduce((sum, [, n]) => sum + n, 0)
  const timeouts = Object.entries(kinds).filter(([kind]) => kind.includes('timeout')).reduce((sum, [, n]) => sum + n, 0)
  return <div className={`qa-box ${side.loadPhase}`}>
    <div className="qa-box-h"><span>Load test · {LOAD_TOTAL.toLocaleString()} requests · 200 users</span><span className={`qa-pill ${side.loadPhase}`}>{statusLabel(side.loadPhase)}</span></div>
    {waiting && side.loadPhase === 'pending' ? <p className="qa-wait">{waiting}</p> : <>
      <div className="qa-bar" role="progressbar" aria-valuemin={0} aria-valuemax={LOAD_TOTAL} aria-valuenow={done}>
        <span className="ok" style={{ width: `${((p?.ok ?? 0) / LOAD_TOTAL) * 100}%` }} />
        <span className="err" style={{ width: `${((p?.errors ?? 0) / LOAD_TOTAL) * 100}%` }} />
      </div>
      <div className="qa-bar-cap"><span>{done.toLocaleString()} / {LOAD_TOTAL.toLocaleString()} sent</span><span>{(p?.ok ?? 0).toLocaleString()} succeeded</span></div>
      <div className="qa-nums">
        <div className={errorRate > 0.01 ? 'bad' : p ? 'good' : ''}><b>{p ? pct(errorRate) : '…'}</b>error rate</div>
        <div><b>{p ? `${(side.load?.p95 ?? p.p95).toLocaleString()}` : '…'}</b>p95 ms</div>
        <div><b>{p ? (side.load?.rps ?? p.rps) : '…'}</b>req/s</div>
      </div>
      {(refused > 0 || timeouts > 0) && <p className="qa-alert">Server stopped accepting connections: {refused.toLocaleString()} refused, {timeouts.toLocaleString()} timed out.</p>}
    </>}
  </div>
}

export function QaPanel({ live, report, developerBusy }: { live: QaLiveState; report?: QaReport; developerBusy: boolean }) {
  const branchWaiting = developerBusy ? 'Waiting for the developer agent to finish the fix…' : 'Queued'
  const t4: QaPhaseStatus = live.branch.attack ? (live.branch.attack.serverErrors === 0 && live.branch.attack.finalUsage === live.branch.attack.ok * live.branch.attack.tokensPerRequest && live.branch.attack.rejected429 > 0 ? 'passed' : 'failed') : live.branch.attackPhase === 'running' ? 'running' : 'pending'
  const planStatus: Record<string, { status: QaPhaseStatus; label?: string }> = {
    T1: { status: live.baselinePhase, label: live.baselinePhase === 'failed' ? 'BUG REPRODUCED' : undefined },
    T2: { status: live.pytestPhase },
    T3: { status: live.branch.attackPhase },
    T4: { status: t4 },
    T5: { status: live.branch.loadPhase },
    T6: { status: live.verdict ? (live.verdict === 'PASS' ? 'passed' : 'failed') : 'pending' },
  }
  const latest = live.activity[live.activity.length - 1]?.message
  return <section className="dark pad" id="qa"><div className="wrap rail" style={{ paddingTop: 72, borderTop: '1px dashed rgba(255,255,255,.18)' }}>
    <div className="sec-head"><div>
      <div className="tag">{live.verdict ? '[ QA AGENT REPORT ]' : '[ QA AGENT · LIVE ]'}</div>
      <h2 style={{ marginTop: 12 }}>{live.verdict ? <>QA verdict: <span className={`qa-verdict ${live.verdict === 'PASS' ? 'pass' : 'fail'}`}>{live.verdict}</span></> : <>The QA Agent is trying to break {live.storyId ?? 'the story'}.</>}</h2>
      <p>{live.verdict ? `Tested against real Postgres and Redis, attacked, load-tested and compared with main. Attempt ${live.attempt}.` : 'It reproduces the bug on main while the developer agent writes the fix, then runs the same attack and load test against the fix.'}</p>
    </div>{report?.commentUrl && <a className="btn mint sm" href={report.commentUrl} target="_blank" rel="noreferrer">QA report on GitHub ↗</a>}</div>

    <div className="qa-top">
      <div className="qa-card qa-plan"><h3>Test plan from the acceptance criteria</h3>
        <ol>{live.plan.map(item => { const s = planStatus[item.id] ?? { status: 'pending' as QaPhaseStatus }; return <li key={item.id} className={s.status}>
          <span className={`qa-pill ${s.status}`}>{s.label ?? statusLabel(s.status)}</span><b>{item.id}</b><span>{item.check}</span></li> })}</ol></div>
      <div className="qa-card qa-feed"><h3>Activity</h3>
        <ul aria-live="polite">{live.activity.map(entry => <li key={entry.id}>{entry.message}</li>)}</ul>
        {!latest && <p className="qa-wait">{live.verdict ? 'Loaded from the finished report.' : 'Starting…'}</p>}</div>
    </div>

    <div className="qa-vs">
      <div className="qa-col"><div className="qa-col-h"><span className="qa-tagline bad">main</span>before the fix</div>
        <AttackCard side={live.main} waiting="Starting the app from main…" /><LoadCard side={live.main} waiting="Queued after the attack" /></div>
      <div className="qa-col"><div className="qa-col-h"><span className="qa-tagline good">this branch</span>after the fix</div>
        <AttackCard side={live.branch} waiting={branchWaiting} /><LoadCard side={live.branch} waiting={branchWaiting} /></div>
    </div>

    <div className="qa-card"><h3>Functional tests (pytest){live.pytest ? `: ${live.pytest.passed} passed, ${live.pytest.failed} failed` : live.pytestPhase === 'running' ? ': running…' : ''}</h3>
      {live.tests.length ? <ul className="qa-tests">{live.tests.map(test => <li key={`${test.file}::${test.name}`} className={test.status}><span>{test.status === 'passed' ? 'PASS' : test.status === 'skipped' ? 'SKIP' : 'FAIL'}</span><code>{test.file}::{test.name}</code>{test.message && <em>{test.message}</em>}</li>)}</ul>
        : <p className="qa-wait">{developerBusy ? 'Runs as soon as the developer agent hands over its branch.' : 'Queued'}</p>}</div>

    {live.verdict && live.findings.length > 0 && <div className="qa-card qa-findings"><h3>Findings{live.verdict === 'FAIL' ? ' sent back to the developer agent' : ''}</h3><ul>{live.findings.map(item => <li key={item}>{item}</li>)}</ul></div>}
    {report && <details className="qa-card"><summary>How this was measured</summary><ul>{report.harnessNotes.map(note => <li key={note}>{note}</li>)}</ul></details>}
  </div></section>
}
