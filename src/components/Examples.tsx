import { PULL_REQUEST_BY_STORY, type DiffRow } from '../data/mock'
import { DiffCode } from './PullRequestView'

interface ExampleCard { id: string; file: string; branch: string; added: number; lines: DiffRow[] }

// Each snippet is curated to the same shape (one hunk, four added lines, one reviewer
// comment) so the three cards line up regardless of which story they're drawn from.
const EXAMPLES: ExampleCard[] = [
  {
    id: 'AB#2417', file: 'src/Auth/SessionTokenValidator.cs', branch: PULL_REQUEST_BY_STORY['AB#2417'].branch, added: PULL_REQUEST_BY_STORY['AB#2417'].added,
    lines: [
      { type: 'hunk', text: '@@ new file @@' },
      { type: 'add', text: 'if (string.IsNullOrWhiteSpace(token))' },
      { type: 'add', text: '    return TokenResult.Unauthenticated("missing");' },
      { type: 'add', text: 'if (session.ExpiresAt <= DateTime.UtcNow)' },
      { type: 'add', text: '    return TokenResult.Unauthenticated("expired");' },
      { type: 'comment', text: 'Fixed in retry 1: this compared against DateTime.Now and failed the expiry test. UtcNow matches how tokens are stored.' },
    ],
  },
  {
    id: 'AB#2440', file: 'src/sandbox/LoginPage.tsx', branch: PULL_REQUEST_BY_STORY['AB#2440'].branch, added: PULL_REQUEST_BY_STORY['AB#2440'].added,
    lines: [
      { type: 'hunk', text: '@@ new file @@' },
      { type: 'add', text: "if (!email.trim() || !password.trim()) {" },
      { type: 'add', text: "  setError('Enter both an email and a password.')" },
      { type: 'add', text: '  return' },
      { type: 'add', text: '}' },
      { type: 'comment', text: 'Fixed in retry 1: this check first ran only inside the native form validator, which reloaded the page before the inline error could render.' },
    ],
  },
  {
    id: 'SEC-101', file: 'src/routes/accounts.ts', branch: 'agent/sec-101-access-control', added: 4,
    lines: [
      { type: 'hunk', text: '@@ routes/accounts.ts @@' },
      { type: 'add', text: 'if (session.userId !== params.id) {' },
      { type: 'add', text: '  logAccessDenied(session.userId, params.id)' },
      { type: 'add', text: '  return res.status(403).end()' },
      { type: 'add', text: '}' },
      { type: 'comment', text: 'Denied cross-account attempts are now recorded before the response is sent, matching the audit requirement.' },
    ],
  },
]

export function Examples({ onLaunch }: { onLaunch: () => void }) {
  return <section className="light pad" id="examples"><div className="wrap rail">
    <div className="sec-head"><div><div className="tag" data-reveal>[ EXAMPLE RUNS ]</div><h2 data-reveal style={{ marginTop: 12 }}>Real diffs the agent opened.</h2><p data-reveal>Every run leaves a trail: the story, the fix, and the reviewer's note on what changed.</p></div></div>
    <div className="examples-grid">{EXAMPLES.map((example, index) => <article className="panel example-card" data-reveal key={example.id} style={{ ['--reveal-delay' as string]: `${index * 80}ms` }}>
      <div className="panel-h"><span>{example.id}</span><span className="ok">+{example.added}</span></div>
      <div className="example-file mono">{example.file}</div>
      <div className="diff example-diff">{example.lines.map((row, i) => row.type === 'comment'
        ? <div className="ln" key={i}><div className="cmt"><b>REVIEW AGENT</b>{row.text}</div></div>
        : <div className={`ln ${row.type === 'hunk' ? 'hunk' : 'add'}`} key={i}><span className="n">{row.type === 'hunk' ? '' : i}</span><span>{row.type === 'add' ? <DiffCode text={row.text} /> : row.text}</span></div>)}
      </div>
      <div className="panel-b example-foot"><span className="badge">{example.branch}</span><button className="example-link" onClick={onLaunch}>See full PR &rarr;</button></div>
    </article>)}</div>
    <div className="examples-more" data-reveal><button className="btn mint" onClick={onLaunch}>See more examples</button></div>
  </div></section>
}
