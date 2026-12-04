import React, { useCallback, useEffect, useReducer, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { getPullRequest, getStories, type PullRequest } from './api/client'
import type { Story } from './data/mock'
import { Hero } from './components/Hero'
import { TrustBar } from './components/TrustBar'
import { LiveRun } from './components/LiveRun'
import type { RunActivity } from './components/LiveRun'
import { RunDashboard } from './components/RunDashboard'
import { Metrics } from './components/Metrics'
import { PullRequestView } from './components/PullRequestView'
import { QaPanel } from './components/qa/QaPanel'
import { applyQaEvent, initialQaLive, qaLiveFromReport } from './components/qa/qaLive'
import { StoryList } from './components/StoryList'
import { TopNav } from './components/TopNav'
import { ContextShowcase } from './components/ContextShowcase'
import { HowItWorks } from './components/HowItWorks'
import { Examples } from './components/Examples'
import { SafetyGrid } from './components/SafetyGrid'
import { TestWave } from './components/TestWave'
import { ConnectRepo } from './components/ConnectRepo'
import { Login } from './components/Login'
import { KpiPage } from './pages/KpiPage'
import { useReveal } from './hooks/useReveal'
import './styles.css'

const AUTH_KEY = 'netsmartz-demo-authed'

function Landing({ onLaunch }: { onLaunch: () => void }) {
  useReveal([])
  return <>
    <TopNav variant="landing" onLaunch={onLaunch} />
    <main id="top"><Hero /><TrustBar /><ContextShowcase /><HowItWorks /><Examples onLaunch={onLaunch} /><SafetyGrid /><TestWave onLaunch={onLaunch} />
      <section className="dark pad" style={{ paddingTop: 0 }}><div className="wrap rail" style={{ borderTop: '1px dashed rgba(255,255,255,.18)', paddingTop: 72, textAlign: 'center' }}>
        <div className="tag" data-reveal>[ TRY IT ]</div>
        <h2 data-reveal style={{ marginTop: 12 }}>Connect your repo. Hand the agent a real story.</h2>
        <p className="lede" data-reveal style={{ margin: '18px auto 32px', maxWidth: '54ch', color: 'var(--on-slate-dim)' }}>Tell us which repository and what you need, then sign in to the console to watch the six stages run and review the pull request it opens.</p>
        <div data-reveal><ConnectRepo onLaunch={onLaunch} /></div>
      </div></section>
    </main>
    <footer className="light"><div className="wrap">Netsmartz Dev Agent Console. Proof of concept. Sample data. Built for demonstration.</div></footer>
  </>
}

function Console({ onSignOut }: { onSignOut: () => void }) {
  const [stories, setStories] = useState<Story[]>([])
  const [selectedId, setSelectedId] = useState('AB#2417')
  const [enabled, setEnabled] = useState(true)
  const [running, setRunning] = useState(false)
  const [pullRequest, setPullRequest] = useState<PullRequest | null>(null)
  const [runs, setRuns] = useState(14)
  const [activity, setActivity] = useState<RunActivity[]>([])
  const [startRequest, setStartRequest] = useState<{ storyId: string; title: string; nonce: number; revisionOf?: string; comment?: string; story?: Story } | null>(null)
  const [resetSignal, setResetSignal] = useState(0)
  const [qaLive, dispatchQa] = useReducer(applyQaEvent, undefined, initialQaLive)
  const selected = stories.find(story => story.id === selectedId) ?? stories[0]
  const qaView = pullRequest?.qaReport && !qaLive.verdict ? qaLiveFromReport(pullRequest.qaReport) : qaLive
  const developerBusy = running && qaLive.pytestPhase === 'pending' && qaLive.branch.attackPhase === 'pending'

  useEffect(() => { void getStories().then(items => { setStories(items); if (items.length) setSelectedId(items[0].id) }).catch(console.error) }, [])
  useReveal([stories.length])
  const setRunState = useCallback((busy: boolean) => setRunning(busy), [])
  const beginStory = (story: Story) => {
    if (!enabled || running) return
    setSelectedId(story.id); setPullRequest(null); dispatchQa('reset'); window.dispatchEvent(new CustomEvent('agent-reset'))
    setStartRequest({ storyId: story.id, title: story.title, nonce: Date.now(), story })
  }
  const beginRevision = (input: { runId: string; storyId: string; comment: string }) => {
    if (!enabled || running) return
    const story = stories.find(item => item.id === input.storyId)
    setSelectedId(input.storyId); setPullRequest(null); dispatchQa('reset'); window.dispatchEvent(new CustomEvent('agent-reset'))
    setStartRequest({ storyId: input.storyId, title: story?.title ?? input.storyId, nonce: Date.now(), revisionOf: input.runId, comment: input.comment, story })
  }
  const createStory = (story: Story) => { setStories(items => [story, ...items]); setSelectedId(story.id) }
  const resetRun = useCallback(() => { setPullRequest(null); setStartRequest(null); dispatchQa('reset') }, [])
  const toggleAgent = () => {
    const next = !enabled; setEnabled(next)
    if (!next && running) { window.dispatchEvent(new CustomEvent('agent-reset')); setResetSignal(value => value + 1); setStartRequest(null); setPullRequest(null); dispatchQa('reset') }
  }
  const completeRun = async (runId: string) => {
    setRuns(value => value + 1)
    try {
      const pr = await getPullRequest(runId)
      setPullRequest(pr)
      if (pr.qaReport) window.setTimeout(() => document.getElementById('qa')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }), 400)
      setActivity(items => [...items, { id: `${runId}-details`, runId, storyId: pr.storyId ?? '', title: pr.title, kind: 'status', message: pr.url ? `Pull request #${pr.number} opened` : pr.localOnly ? 'Local workspace run; no remote pull request' : 'Run summary ready', time: Date.now(), details: { runnerMode: pr.runnerMode, sourceRepo: pr.sourceRepo, workspace: pr.workspace, baseBranch: pr.baseBranch, branch: pr.branch, pullRequestUrl: pr.url, pullRequestNumber: pr.number } }])
    }
    catch (error) { console.error(error) }
  }

  return <>
    <TopNav variant="console" enabled={enabled} onToggle={toggleAgent} onSignOut={onSignOut} />
    <main id="top">
      <StoryList stories={stories} selected={selectedId} busy={running} enabled={enabled} onStart={beginStory} onCreate={createStory} />
      <LiveRun enabled={enabled} startRequest={startRequest} onComplete={runId => void completeRun(runId)} onRunState={setRunState} onReset={resetRun} onActivity={item => setActivity(items => [...items, item])} resetSignal={resetSignal} onQaEvent={dispatchQa} />
      {qaView.started && <QaPanel live={qaView} report={pullRequest?.qaReport} developerBusy={developerBusy} />}
      <RunDashboard activity={activity} />
      <PullRequestView key={pullRequest?.id ?? 'empty'} pullRequest={pullRequest} enabled={enabled} runBusy={running} onRequestRevision={beginRevision} />
      <Metrics runs={runs} />
    </main>
    <footer className="light"><div className="wrap">Netsmartz Dev Agent Console. Proof of concept. Sample data. Built for demonstration.</div></footer>
    <span className="sr-only" aria-live="polite">{selected ? `Selected ${selected.id}` : ''}</span>
  </>
}

function App() {
  const [authed, setAuthed] = useState(() => sessionStorage.getItem(AUTH_KEY) === '1')
  const [showLogin, setShowLogin] = useState(false)

  const handleLogin = (_email: string) => {
    sessionStorage.setItem(AUTH_KEY, '1')
    setAuthed(true); setShowLogin(false)
    window.scrollTo({ top: 0 })
  }
  const handleSignOut = () => {
    sessionStorage.removeItem(AUTH_KEY)
    setAuthed(false); setShowLogin(false)
    window.scrollTo({ top: 0 })
  }

  if (authed) return <Console onSignOut={handleSignOut} />
  if (showLogin) return <>
    <TopNav variant="landing" onLaunch={() => setShowLogin(true)} />
    <Login onLogin={handleLogin} onBack={() => setShowLogin(false)} />
  </>
  return <Landing onLaunch={() => setShowLogin(true)} />
}

function Root() {
  return window.location.pathname.replace(/\/$/, '') === '/kpis' ? <KpiPage /> : <App />
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><Root /></React.StrictMode>)
