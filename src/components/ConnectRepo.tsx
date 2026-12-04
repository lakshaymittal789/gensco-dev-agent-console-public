import { useState, type FormEvent } from 'react'

interface ConnectRepoProps { onLaunch: () => void }

export function ConnectRepo({ onLaunch }: ConnectRepoProps) {
  const [repo, setRepo] = useState('')
  const [story, setStory] = useState('')
  const [sent, setSent] = useState(false)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!repo.trim() || !story.trim()) return
    setSent(true)
  }

  if (sent) return <div className="story-create" style={{ maxWidth: 560, margin: '0 auto', textAlign: 'left' }}>
    <span className="badge ai" style={{ alignSelf: 'flex-start' }}>RECEIVED · PREVIEW ONLY</span>
    <p style={{ margin: '10px 0 0' }}><b>Repo:</b> {repo}</p>
    <p style={{ margin: '6px 0 0' }}><b>Story:</b> {story}</p>
    <p style={{ margin: '14px 0 0', color: 'var(--on-slate-dim)' }}>This preview doesn't run the pipeline. In a live deployment, the agent clones this repository, opens a branch, and comes back here with a real pull request for you to review. Sign in to see that full flow run against our sandbox repo.</p>
    <button className="btn mint sm" onClick={onLaunch}>Launch console</button>
  </div>

  return <form className="story-create" onSubmit={submit} style={{ maxWidth: 560, margin: '0 auto', textAlign: 'left' }}>
    <label htmlFor="connectRepo">Your repository</label>
    <input id="connectRepo" type="text" value={repo} onChange={event => setRepo(event.target.value)} placeholder="github.com/your-org/your-repo" required />
    <label htmlFor="connectStory">What should the agent build or fix?</label>
    <textarea id="connectStory" rows={3} value={story} onChange={event => setStory(event.target.value)} placeholder="e.g. Add rate limiting to the /login endpoint" required />
    <button className="btn mint" type="submit">Send to agent</button>
  </form>
}
