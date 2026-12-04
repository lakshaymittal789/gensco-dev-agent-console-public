import { useState } from 'react'
import type { Story } from '../data/mock'

interface StoryListProps { stories: Story[]; selected: string; busy: boolean; enabled: boolean; onStart: (story: Story) => void; onCreate: (story: Story) => void }
export function StoryList({ stories, selected, busy, enabled, onStart, onCreate }: StoryListProps) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [prompt, setPrompt] = useState('')

  const submit = () => {
    const text = prompt.trim()
    if (!text) return
    const lines = text.split('\n').map(line => line.trim()).filter(Boolean)
    const story: Story = {
      id: `CUSTOM-${Date.now().toString(36).toUpperCase()}`,
      title: title.trim() || lines[0].slice(0, 80),
      pts: 3,
      ac: lines.length ? lines : [text],
    }
    onCreate(story)
    setTitle(''); setPrompt(''); setOpen(false)
  }

  return <section className="dark pad" id="stories"><div className="wrap rail">
    <div className="sec-head"><div><div className="tag">[ STORIES ]</div><h2 style={{ marginTop: 12 }}>Pick a story. Hand it over.</h2><p>These stories sit in a sandbox GitHub project. Choose one and the agent takes it from here, or write your own.</p></div>
      <button className="btn ghost" onClick={() => setOpen(value => !value)}>{open ? 'Cancel' : '+ Create story'}</button></div>
    {open ? <div className="story-create">
      <label htmlFor="storyTitle">Title <span style={{ opacity: .7 }}>(optional)</span></label>
      <input id="storyTitle" type="text" value={title} onChange={event => setTitle(event.target.value)} placeholder="e.g. Add a dark mode toggle" maxLength={120} />
      <label htmlFor="storyPrompt">What should the agent build?</label>
      <textarea id="storyPrompt" rows={4} value={prompt} onChange={event => setPrompt(event.target.value)} placeholder={'Describe the change in your own words. One line per acceptance criterion works best, e.g.\nAdd a toggle in settings that switches the site to dark mode\nThe choice is remembered after a page reload'} />
      <button className="btn mint sm" disabled={!prompt.trim()} onClick={submit}>Create story</button>
    </div> : null}
    <div className="stories">{stories.map((story, index) => <article className={`story${story.id === selected ? ' active' : ''}`} data-reveal key={story.id} style={{ ['--reveal-delay' as string]: `${index * 65}ms` }}>
      <div className="id"><span>{story.id}</span><span className="pill">{story.pts} pts</span></div><h3>{story.title}</h3><ul>{story.ac.map(criterion => <li key={criterion}>{criterion}</li>)}</ul>
      <button className="btn mint go" disabled={busy || !enabled} title={enabled ? '' : 'The agent is switched off'} onClick={() => onStart(story)}>Send to agent</button>
    </article>)}</div>
  </div></section>
}
