import { useEffect, useRef, useState } from 'react'
import { STAGES, STAGES_BY_STORY, type Stage, type Story } from '../data/mock'
import { startRun, stopRun, streamRunEvents, type RunEvent } from '../api/client'
import type { QaLiveEvent } from '../data/qa'

type Status = 'queued' | 'running' | 'retry' | 'done'
export const ROLE_LABELS: Record<(typeof STAGES)[number]['agent'], string> = { planner: 'Planner', coder: 'Developer', tester: 'QA', reviewer: 'Reviewer' }
export interface RunActivity { id: string; runId: string; storyId: string; title: string; kind: 'stage' | 'log' | 'status'; message: string; time: number; details?: { runnerMode?: string; sourceRepo?: string; workspace?: string; baseBranch?: string; branch?: string; pullRequestUrl?: string; pullRequestNumber?: number } }
interface LiveRunProps { enabled: boolean; startRequest: { storyId: string; title: string; nonce: number; revisionOf?: string; comment?: string; story?: Story } | null; onComplete: (runId: string) => void; onRunState: (busy: boolean) => void; onReset: () => void; onActivity: (activity: RunActivity) => void; resetSignal: number; onQaEvent?: (event: QaLiveEvent) => void }

export function StageArt({ index }: { index: number }) {
  const glyphs = [
    <g key="g" stroke="white" strokeWidth="3" strokeLinecap="round"><path d="M215 125h70M215 150h55M215 175h70" /></g>,
    <g key="g" stroke="white" strokeWidth="3" fill="none"><circle cx="250" cy="120" r="9"/><circle cx="220" cy="180" r="9"/><circle cx="280" cy="180" r="9"/><path d="m246 129-22 42m30-42 22 42"/></g>,
    <g key="g" stroke="white" strokeWidth="2.5" fill="white"><circle cx="220" cy="125" r="5"/><circle cx="280" cy="125" r="5"/><circle cx="250" cy="150" r="5"/><circle cx="220" cy="180" r="5"/><circle cx="280" cy="180" r="5"/><path d="m220 125 30 25 30-25m-30 25-30 30m30-30 30 30" fill="none"/></g>,
    <g key="g" stroke="white" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round"><path d="m232 125-24 25 24 25m36-50 24 25-24 25m-10-55-16 60"/></g>,
    <g key="g" stroke="white" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round"><path d="m215 130 13 13 20-25m-33 57 13 13 20-25m14-33h26m-26 45h26"/></g>,
    <g key="g" stroke="white" strokeWidth="3" fill="none"><circle cx="225" cy="125" r="8"/><circle cx="225" cy="180" r="8"/><circle cx="278" cy="140" r="8"/><path d="M225 133v39m0-22q0-10 45-10"/></g>,
  ]
  return <svg viewBox="0 0 500 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g stroke="#8d92b8" strokeOpacity=".35" strokeWidth="1">{Array.from({ length: 21 }, (_, i) => <line key={`x${i}`} x1={i * 25} y1="0" x2={i * 25} y2="300"/>)}{Array.from({ length: 13 }, (_, i) => <line key={`y${i}`} x1="0" y1={i * 25} x2="500" y2={i * 25}/>)}</g><rect x="185" y="95" width="130" height="110" fill="#5b7cf5"/>{glyphs[index]}{[[185,95],[315,95],[185,205],[315,205]].map(([x,y]) => <rect key={`${x}${y}`} x={x-6} y={y-6} width="12" height="12" fill="#f4ef6b"/>)}<rect x="95" y="60" width="14" height="14" fill="#f3a8f0"/><rect x="395" y="225" width="14" height="14" fill="#f3a8f0"/></svg>
}

export function LiveRun({ enabled, startRequest, onComplete, onRunState, onReset, onActivity, resetSignal, onQaEvent }: LiveRunProps) {
  const [activeStages, setActiveStages] = useState<Stage[]>(STAGES)
  const [statuses, setStatuses] = useState<Status[]>(STAGES.map(() => 'queued'))
  const [logs, setLogs] = useState<string[][]>(STAGES.map(() => []))
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState(0)
  const [tokens, setTokens] = useState(0)
  const [sub, setSub] = useState('Nothing is running. Send a story to the agent to start.')
  const [runStatus, setRunStatus] = useState('IDLE')
  const cancelRef = useRef<(() => void) | undefined>()
  const generation = useRef(0)
  const activeRunId = useRef('')
  const activeStory = useRef<{ id: string; title: string } | null>(null)
  const startedNonce = useRef<number | null>(null)
  const [resetDisabled, setResetDisabled] = useState(true)
  useEffect(() => { return () => cancelRef.current?.() }, [])
  useEffect(() => {
    if (!resetSignal) return
    generation.current += 1
    void stopRun(activeRunId.current).catch(() => undefined)
    activeRunId.current = ''
    cancelRef.current?.(); cancelRef.current = undefined
    setRunning(false); onRunState(false); setActiveStages(STAGES); setStatuses(STAGES.map(() => 'queued')); setLogs(STAGES.map(() => [])); setProgress(0); setTokens(0); setSub('Agent switched off. The run was stopped.'); setRunStatus('IDLE'); setResetDisabled(true)
  }, [resetSignal, onRunState])

  const handleEvent = (event: RunEvent, currentRunId: string) => {
    if (event.type === 'qa') { if (event.qa) onQaEvent?.(event.qa); return }
    const story = activeStory.current
    if (story) {
      const message = event.message ?? (event.type === 'stage-start' ? `${event.agent ?? 'Agent'} started` : event.type === 'stage-done' ? `${event.agent ?? 'Agent'} finished` : event.type === 'complete' ? 'Run completed' : event.type === 'stopped' ? 'Run stopped' : event.type === 'failed' ? 'Run failed' : '')
      if (message) onActivity({ id: `${currentRunId}-${Date.now()}-${Math.random()}`, runId: currentRunId, storyId: story.id, title: story.title, kind: event.type === 'stage-log' ? 'log' : event.type.includes('stage') ? 'stage' : 'status', message, time: Date.now() })
    }
    if (event.type === 'stage-start') { setStatuses(old => old.map((s, i) => i === event.stage ? 'running' : s)); window.dispatchEvent(new CustomEvent('agent-stage', { detail: { agent: event.agent, state: 'on' } })) }
    if (event.type === 'stage-log') { setLogs(old => old.map((items, i) => i === event.stage ? [...items, event.message ?? ''] : items)); setTokens(n => n + (event.tokens ?? 0)); if (event.message && /^pipeline: \d+ failure|sending \d+ finding/.test(event.message)) setStatuses(old => old.map((s, i) => i === event.stage ? 'retry' : s)) }
    if (event.type === 'stage-done') { setStatuses(old => old.map((s, i) => i === event.stage ? 'done' : s)); setProgress(Math.round(((event.stage + 1) / activeStages.length) * 100)); if (event.agent) window.dispatchEvent(new CustomEvent('agent-stage', { detail: { agent: event.agent, state: 'done' } })) }
    if (event.type === 'complete') {
      activeRunId.current = ''; setRunning(false); onRunState(false); setRunStatus(!event.message || event.message.includes('pull request') ? 'DONE. PULL REQUEST OPEN' : 'DONE. LOCAL REVIEW READY'); if (event.message) setSub(event.message); setResetDisabled(false); cancelRef.current = undefined; onComplete(currentRunId)
      document.getElementById('pr')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
    }
    if (event.type === 'stopped') { activeRunId.current = ''; setRunning(false); onRunState(false); setRunStatus('STOPPED BY HUMAN'); setSub(event.message ?? 'Run stopped.'); setResetDisabled(false); cancelRef.current = undefined }
    if (event.type === 'failed') { activeRunId.current = ''; setRunning(false); onRunState(false); setRunStatus('RUN FAILED'); setSub(event.message ?? 'The agent process failed.'); setResetDisabled(false); cancelRef.current = undefined }
  }

  const begin = async (request: { storyId: string; title: string; revisionOf?: string; comment?: string; story?: Story }) => {
    if (running || !enabled) return
    const currentGeneration = ++generation.current
    activeStory.current = { id: request.storyId, title: request.title }
    const stages = STAGES_BY_STORY[request.storyId] ?? STAGES
    setActiveStages(stages)
    setRunning(true); onRunState(true); setResetDisabled(true); setStatuses(stages.map(() => 'queued')); setLogs(stages.map(() => [])); setProgress(0); setTokens(0); setRunStatus('RUNNING')
    try {
      const run = await startRun(request.storyId, { revisionOf: request.revisionOf, comment: request.comment, story: request.story })
      if (generation.current !== currentGeneration) { await stopRun(run.id).catch(() => undefined); return }
      activeRunId.current = run.id
      onActivity({ id: `${run.id}-sent`, runId: run.id, storyId: request.storyId, title: request.title, kind: 'status', message: request.revisionOf ? `Revision sent to agent: ${request.comment ?? ''}` : `Story sent to agent`, time: Date.now() })
      // Install the stream after the identifier is known; completion carries this run id to PR loading.
      cancelRef.current = streamRunEvents(run.id, event => handleEvent(event, run.id))
      setSub(request.revisionOf ? `Applying requested changes to ${request.storyId}: ${request.title}` : `Running ${request.storyId}: ${request.title}`)
      document.getElementById('run')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
    } catch (error) { if (generation.current !== currentGeneration) return; setRunning(false); onRunState(false); setRunStatus('RUN FAILED'); setSub(error instanceof Error ? error.message : 'Could not start the run.') }
  }
  useEffect(() => {
    if (!startRequest || !enabled) return
    // Guards against a duplicate real run (e.g. React StrictMode's double effect-invoke in dev, or a
    // second click landing before state settles): a nonce only ever starts a run once.
    if (startedNonce.current === startRequest.nonce) return
    startedNonce.current = startRequest.nonce
    void begin(startRequest)
  }, [startRequest?.nonce, enabled])
  const reset = () => { generation.current += 1; void stopRun(activeRunId.current).catch(() => undefined); activeRunId.current = ''; cancelRef.current?.(); cancelRef.current = undefined; window.dispatchEvent(new CustomEvent('agent-reset')); onReset(); setRunning(false); onRunState(false); setActiveStages(STAGES); setStatuses(STAGES.map(() => 'queued')); setLogs(STAGES.map(() => [])); setProgress(0); setTokens(0); setSub('Nothing is running. Send a story to the agent to start.'); setRunStatus('IDLE'); setResetDisabled(true) }

  return <section className="dark pad" id="run" style={{ paddingTop: 0 }}><div className="wrap rail" style={{ paddingTop: 72, borderTop: '1px dashed rgba(255,255,255,.18)' }}>
    <div className="sec-head"><div><div className="tag">[ LIVE RUN ]</div><h2 style={{ marginTop: 12 }}>Six stages, one story.</h2><p id="runSub">{sub}</p></div><button className="btn mint" id="reset" disabled={resetDisabled} onClick={reset}>Reset run</button></div>
    <div className="steps">{activeStages.map((stage, i) => <article className="step" data-s={statuses[i]} data-reveal key={i} style={{ ['--reveal-delay' as string]: `${(i % 3) * 55}ms` }}><div className="frame hatch"><div className="art"><StageArt index={i}/></div></div><div className="lab"><span>STEP 0{i+1}</span><span className="pill">{ROLE_LABELS[stage.agent]}</span><span className="status">{statuses[i] === 'retry' ? 'retrying' : statuses[i]}</span></div><h3>{stage.name}</h3><p>{stage.desc}</p><div className="log">{logs[i].map((line, index) => <div key={`${index}${line}`}>{line}</div>)}</div></article>)}</div>
    <div className="runbar"><span id="runStatus">{runStatus}</span><div className="progress" aria-hidden="true"><span id="bar" style={{ width: `${progress}%` }}/></div><span id="runCost">tokens {tokens.toLocaleString()} &nbsp;|&nbsp; cost ${(tokens * .000011).toFixed(2)}</span></div>
    <span className="sr-only" aria-live="polite">{runStatus}</span>
  </div></section>
}
