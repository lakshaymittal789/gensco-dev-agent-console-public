import type { RunRow } from '../../data/kpiSample'

function pillClass(decision: RunRow['decision']) {
  return decision === 'Approved' ? 'ok' : decision === 'Pending review' ? 'pend' : 'chg'
}

export function RunsTable({ runs }: { runs: RunRow[] }) {
  return <table className="kd-tbl">
    <thead><tr><th>Story</th><th>Title</th><th className="num">Stages</th><th className="num">Tests</th><th className="num">Comments</th><th className="num">Cost</th><th>Human decision</th></tr></thead>
    <tbody>{runs.map(r => <tr key={r.story}>
      <td><code>{r.story}</code></td><td>{r.title}</td><td className="num">{r.stages}</td><td className="num">{r.tests}</td>
      <td className="num">{r.comments}</td><td className="num">{r.cost}</td>
      <td><span className={`kd-pill ${pillClass(r.decision)}`}>{r.decision}</span></td>
    </tr>)}</tbody>
  </table>
}
