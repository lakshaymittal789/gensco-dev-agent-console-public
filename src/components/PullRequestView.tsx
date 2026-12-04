import { useState } from 'react'
import { DIFF_BY_STORY, PULL_REQUEST_BY_STORY, MOCK_PULL_REQUEST } from '../data/mock'
import { submitReview, type ReviewDecision, type PullRequest } from '../api/client'

interface PullRequestViewProps { pullRequest: PullRequest | null; enabled: boolean; runBusy: boolean; onRequestRevision: (input: { runId: string; storyId: string; comment: string }) => void }
export function PullRequestView({ pullRequest, enabled, runBusy, onRequestRevision }: PullRequestViewProps) {
  const [result, setResult] = useState('')
  const [busy, setBusy] = useState(false)
  const [reviewed, setReviewed] = useState(false)
  const [comment, setComment] = useState('')
  const decide = async (decision: ReviewDecision) => {
    if (!pullRequest || busy || reviewed) return
    setBusy(true)
    try { const response = await submitReview(pullRequest.id, decision); setResult(response.message); setReviewed(true) }
    catch (error) { setResult(error instanceof Error ? error.message : 'Review could not be submitted.') }
    finally { setBusy(false) }
  }
  const requestChanges = async () => {
    if (!pullRequest || busy || reviewed) return
    setBusy(true)
    try {
      const response = await submitReview(pullRequest.id, 'changes')
      const note = comment.trim()
      const canRerun = note && pullRequest.runId && pullRequest.storyId && enabled && !runBusy
      setResult(canRerun ? `${response.message} Rerunning the agent with your feedback…` : response.message)
      setReviewed(true)
      if (canRerun) onRequestRevision({ runId: pullRequest.runId!, storyId: pullRequest.storyId!, comment: note })
    } catch (error) { setResult(error instanceof Error ? error.message : 'Review could not be submitted.') }
    finally { setBusy(false) }
  }
  const revisionDisabled = busy || reviewed || runBusy
  const storyKey = pullRequest?.storyId ?? ''
  const diff = DIFF_BY_STORY[storyKey] ?? DIFF_BY_STORY['AB#2417']
  const prMock = PULL_REQUEST_BY_STORY[storyKey] ?? MOCK_PULL_REQUEST
  return <section className="light pad" id="pr"><div className="wrap rail"><div className="sec-head"><div><div className="tag">[ PULL REQUEST ]</div><h2 style={{ marginTop: 12 }}>Ready for a human.</h2><p>The pull request opens only after the build and tests pass. The agent can comment. It cannot approve or merge.</p></div></div>
    {!pullRequest ? <div id="prEmpty" className="panel empty">Send a story to the agent to open its pull request.<span className="mono">The review screen fills in when stage 6 finishes.</span></div> : pullRequest.url ? <div id="prBody" className="panel local-review"><div className="panel-b"><div className="badge ai">REAL PULL REQUEST · GITHUB</div><h3>{pullRequest.title}</h3>
      <div className="badges"><span className="badge">{pullRequest.branch}</span><span className="badge">#{pullRequest.number}</span></div>
      <p>The Netsmartz Agent pushed this branch to GitHub and opened a real pull request. Nothing was merged — review it on GitHub or below.</p>
      <p><a className="btn mint sm" href={pullRequest.url} target="_blank" rel="noreferrer">View pull request on GitHub ↗</a></p>
      {pullRequest.diff ? <LocalDiffView diff={pullRequest.diff} /> : null}
      <div className="human">Human review required. The agent cannot approve or merge this pull request.
        <label className="mono" htmlFor="revisionNoteGh" style={{ display: 'block', marginTop: 14 }}>What should change? <span style={{ opacity: .7 }}>(optional — leave blank to just record feedback)</span></label>
        <textarea id="revisionNoteGh" rows={2} value={comment} onChange={event => setComment(event.target.value)} disabled={revisionDisabled} placeholder={'e.g. add a "remember me" checkbox'} />
        <div className="row"><button className="btn mint sm" disabled={busy || reviewed} onClick={() => void decide('approve')}>Record human review</button><button className="btn ghost sm" disabled={revisionDisabled} onClick={() => void requestChanges()}>{comment.trim() ? 'Request changes & rerun agent' : 'Request changes'}</button></div>
        <div className="human res" role="status" aria-live="polite" style={{ padding: 0, marginTop: 12, background: 'none' }}>{result}</div></div></div></div> : pullRequest.localOnly ? <div id="prBody" className="panel local-review"><div className="panel-b"><div className="badge ai">LOCAL WORKSPACE · NO REMOTE PR</div><h3>{pullRequest.title}</h3><p>{pullRequest.diff ? 'The Netsmartz Agent finished in the configured repository. This is the real, unstaged diff read from that working tree — no branch was pushed and no pull request was opened.' : 'The Netsmartz Agent finished in the configured repository. Check its streamed summary, then review the working tree and diff there. No diff was found (or git was unavailable); no branch was pushed and no pull request was opened.'}</p>
      {pullRequest.diff ? <LocalDiffView diff={pullRequest.diff} /> : null}
      <div className="human">Human review required. The agent cannot approve or merge changes.
        <label className="mono" htmlFor="revisionNote" style={{ display: 'block', marginTop: 14 }}>What should change? <span style={{ opacity: .7 }}>(optional — leave blank to just record feedback)</span></label>
        <textarea id="revisionNote" rows={2} value={comment} onChange={event => setComment(event.target.value)} disabled={revisionDisabled} placeholder={'e.g. add a "remember me" checkbox'} />
        <div className="row"><button className="btn mint sm" disabled={busy || reviewed} onClick={() => void decide('approve')}>Record human review</button><button className="btn ghost sm" disabled={revisionDisabled} onClick={() => void requestChanges()}>{comment.trim() ? 'Request changes & rerun agent' : 'Request changes'}</button></div>
        <div className="human res" role="status" aria-live="polite" style={{ padding: 0, marginTop: 12, background: 'none' }}>{result}</div></div></div></div> : <div id="prBody" className="pr-grid">
      <div className="panel"><div className="panel-h"><span>{prMock.file}</span><span className="ok">+{prMock.added} &nbsp; -{prMock.removed}</span></div><div className="diff" id="diff">{diff.map((row, index) => row.type === 'comment' ? <div className="ln" key={index}><div className="cmt"><b>REVIEW AGENT</b>{row.text}</div></div> : <div className={`ln ${row.type === 'hunk' ? 'hunk' : 'add'}`} key={index}><span className="n">{row.type === 'hunk' ? '' : index}</span><span>{row.type === 'add' ? <DiffCode text={row.text}/> : row.text}</span></div>)}</div></div>
      <div><div className="panel"><div className="panel-b"><div className="pr-title">{pullRequest.title}</div><div className="badges"><span className="badge ai">ai-generated</span><span className="badge">{prMock.branch}</span><span className="badge">target: {prMock.target}</span><span className="badge">linked: {pullRequest.title.split(' ')[0]}</span></div></div></div>
        <div className="panel" style={{ marginTop: 16 }}><div className="panel-h"><span>QA Agent &middot; Test Results</span><span className="ok">pipeline green</span></div><div className="panel-b"><p style={{ margin: '0 0 12px' }}>Generated {prMock.tests.passed + prMock.tests.failed} tests from the acceptance criteria below, ran the pipeline, and fixed {prMock.tests.fixed} failure{prMock.tests.fixed === 1 ? '' : 's'} on retry.</p><div className="tests"><div><b>{prMock.tests.passed}</b>passed</div><div><b>{prMock.tests.failed}</b>failed</div><div><b>{prMock.tests.fixed}</b>fixed by agent on retry 1 of 3</div></div>
          <div className="table-scroll"><table><thead><tr><th>Acceptance criterion</th><th>Task</th><th>Test</th></tr></thead><tbody>{prMock.criteria.map(row => <tr key={row.task}><td>{row.criterion}</td><td><code>{row.task}</code></td><td><code>{row.test}</code> <span className="ok">pass</span></td></tr>)}</tbody></table></div>
        </div></div>
        <div className="human">Human review required. The agent cannot approve or merge this pull request.<div className="row"><button className="btn mint sm" disabled={busy || reviewed} onClick={() => void decide('approve')}>Approve</button><button className="btn ghost sm" disabled={busy || reviewed} onClick={() => void decide('changes')}>Request changes</button><button className="btn ghost sm" disabled title="Only a human can merge">Merge (human only)</button></div><div className="human res" role="status" aria-live="polite" style={{ padding: 0, marginTop: 12, background: 'none' }}>{result}</div></div>
      </div>
    </div>}
  </div></section>
}

type DiffLine = { type: 'hunk' | 'add' | 'rm' | 'ctx'; text: string }
type DiffFile = { path: string; added: number; removed: number; lines: DiffLine[] }

function parseDiff(diff: string): DiffFile[] {
  const files: DiffFile[] = []
  let current: DiffFile | null = null
  for (const line of diff.split('\n')) {
    const fileMatch = line.match(/^diff --git a\/(.+) b\/(.+)$/)
    if (fileMatch) { current = { path: fileMatch[2], added: 0, removed: 0, lines: [] }; files.push(current); continue }
    if (!current) continue
    if (line.startsWith('---') || line.startsWith('+++') || line.startsWith('index ') || line.startsWith('new file mode') || line.startsWith('deleted file mode')) continue
    if (line.startsWith('@@')) { current.lines.push({ type: 'hunk', text: line }); continue }
    if (line.startsWith('+')) { current.added += 1; current.lines.push({ type: 'add', text: line.slice(1) }); continue }
    if (line.startsWith('-')) { current.removed += 1; current.lines.push({ type: 'rm', text: line.slice(1) }); continue }
    current.lines.push({ type: 'ctx', text: line.slice(1) })
  }
  return files
}

function LocalDiffView({ diff }: { diff: string }) {
  const files = parseDiff(diff)
  if (!files.length) return null
  return <>{files.map(file => <div className="panel" style={{ marginTop: 16 }} key={file.path}>
    <div className="panel-h"><span>{file.path}</span><span className="ok">+{file.added} &nbsp; -{file.removed}</span></div>
    <div className="diff">{file.lines.map((line, index) => <div className={`ln ${line.type === 'hunk' ? 'hunk' : line.type === 'add' ? 'add' : line.type === 'rm' ? 'rm' : ''}`} key={index}>
      <span className="n">{line.type === 'add' ? '+' : line.type === 'rm' ? '-' : ''}</span><span>{line.text}</span>
    </div>)}</div>
  </div>)}</>
}

const KEYWORDS = ['public sealed class', 'private readonly', 'public', 'return', 'if', 'var', 'string', 'is null', 'const', 'function', 'export', 'import', 'from']
const TYPES = ['SessionTokenValidator', 'ITokenStore', 'TokenResult', 'DateTime', 'LoginPage', 'FormEvent', 'useState']
const KEYWORD_RE = new RegExp(`^(${KEYWORDS.join('|')})$`)
const TYPE_RE = new RegExp(`^(${TYPES.join('|')})$`)

export function DiffCode({ text }: { text: string }) {
  const parts = text.split(new RegExp(`(${[...KEYWORDS, ...TYPES].join('|')}|"[^"]*"|'[^']*')`, 'g'))
  return <>{parts.map((part, index) => {
    if (KEYWORD_RE.test(part)) return <span className="kw" key={index}>{part}</span>
    if (TYPE_RE.test(part)) return <span className="ty" key={index}>{part}</span>
    if (/^["']/.test(part)) return <span className="st" key={index}>{part}</span>
    return part
  })}</>
}
