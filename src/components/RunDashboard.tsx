import type { RunActivity } from './LiveRun'

function clock(time: number) {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(time)
}

export function RunDashboard({ activity }: { activity: RunActivity[] }) {
  const runs = new Map<string, RunActivity[]>()
  activity.forEach(item => runs.set(item.runId, [...(runs.get(item.runId) ?? []), item]))
  const runRows = [...runs.entries()].map(([id, items]) => ({ id, items, latest: items[items.length - 1] })).reverse()
  const gitEvents = activity.filter(item => /git\s+(pull|push|fetch|checkout|clone|commit)|pull request|branch/i.test(item.message))
  return <section className="dark pad dashboard" id="dashboard"><div className="wrap rail" style={{ paddingTop: 72, borderTop: '1px dashed rgba(255,255,255,.18)' }}>
    <div className="sec-head"><div><div className="tag">[ RUN DASHBOARD ]</div><h2 style={{ marginTop: 12 }}>What the agent did.</h2><p>Run summaries, sent stories, and git or pull request activity from this browser session.</p></div><div className="dashboard-count">{runRows.length} RUN{runRows.length === 1 ? '' : 'S'} &nbsp;·&nbsp; {activity.length} EVENTS</div></div>
    {!runRows.length ? <div className="dashboard-empty">No agent runs yet. Send a story to see its activity here.</div> : <div className="dashboard-grid">
      <div className="dashboard-panel"><div className="dashboard-panel-head"><span>RUN HISTORY</span><span>{runRows.length} recent</span></div>{runRows.map(({ id, items, latest }) => {
        const sent = items.find(item => item.id.endsWith('-sent'))
        const details = [...items].reverse().find(item => item.details)?.details
        const stages = new Set(items.filter(item => item.kind === 'stage').map(item => item.message))
        const logs = items.filter(item => item.kind === 'log')
        return <article className="dashboard-run" key={id}><div className="dashboard-run-top"><div><b>{sent?.storyId ?? latest.storyId}</b><span>{sent?.title ?? latest.title}</span></div><time>{clock(latest.time)}</time></div><div className="dashboard-run-meta"><span className={`dashboard-dot ${/failed|stopped/i.test(latest.message) ? 'bad' : /complete|opened pull request/i.test(latest.message) ? 'good' : ''}`}/>{latest.message}{' '}{stages.size ? `· ${stages.size} stage updates` : ''}{' '}{logs.length ? `· ${logs.length} log entries` : ''}</div>
          {details && <dl className="dashboard-details">
            {details.runnerMode && <div><dt>Runner environment</dt><dd>{details.runnerMode}</dd></div>}
            {details.sourceRepo && <div><dt>Source repository</dt><dd>{details.sourceRepo}</dd></div>}
            {details.baseBranch && <div><dt>Synced from</dt><dd>{details.baseBranch}</dd></div>}
            {details.workspace && <div><dt>Sandbox workspace</dt><dd title={details.workspace}>{details.workspace}</dd></div>}
            {details.branch && <div><dt>Agent branch</dt><dd>{details.branch}</dd></div>}
            {details.pullRequestUrl && <div><dt>Pull request</dt><dd><a href={details.pullRequestUrl} target="_blank" rel="noreferrer">#{details.pullRequestNumber} · View on GitHub ↗</a></dd></div>}
            {!details.sourceRepo && <div><dt>Source</dt><dd>Configured local workspace</dd></div>}
          </dl>}
        </article>
      })}</div>
      <div className="dashboard-panel"><div className="dashboard-panel-head"><span>GIT & DELIVERY ACTIVITY</span><span>{gitEvents.length} events</span></div>{gitEvents.length ? <div className="dashboard-feed">{[...gitEvents].reverse().slice(0, 10).map(item => <div className="dashboard-event" key={item.id}><time>{clock(item.time)}</time><div><b>{item.storyId}</b><p>{item.message}</p></div></div>)}</div> : <div className="dashboard-no-events">Git commands and PR updates will appear here when the agent reports them in its run logs.</div>}</div>
    </div>}
  </div></section>
}
