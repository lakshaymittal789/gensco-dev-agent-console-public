export type AgentName = 'planner' | 'coder' | 'tester' | 'reviewer'
export type AgentState = 'idle' | 'on' | 'done'

const AGENTS: { key: AgentName; label: string }[] = [
  { key: 'planner', label: 'PLANNER' },
  { key: 'coder', label: 'CODER' },
  { key: 'tester', label: 'QA AGENT' },
  { key: 'reviewer', label: 'REVIEW' },
]

export function AgentStrip({ states, note }: { states: Record<AgentName, AgentState>; note: string }) {
  return <>
    <div className="agent-strip" aria-label="Agent status">
      {AGENTS.map(a => <span key={a.key} className={states[a.key] !== 'idle' ? states[a.key] : ''}><i />{a.label}</span>)}
    </div>
    <span className="agent-note" role="status" aria-live="polite">{note}</span>
  </>
}
