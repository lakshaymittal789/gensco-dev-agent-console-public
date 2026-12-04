import { useRef } from 'react'

export interface DashboardTab { id: string; label: string }

export function DashboardTabs({ tabs, activeId, onChange }: { tabs: DashboardTab[]; activeId: string; onChange: (id: string) => void }) {
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({})

  const moveFrom = (currentIndex: number, delta: number) => {
    const next = tabs[(currentIndex + delta + tabs.length) % tabs.length]
    onChange(next.id)
    buttons.current[next.id]?.focus()
  }

  return <div className="kd-tabs" role="tablist" aria-label="Dashboards">
    {tabs.map((tab, index) => <button
      key={tab.id}
      ref={el => { buttons.current[tab.id] = el }}
      className="kd-tab" role="tab" type="button"
      id={`tab-${tab.id}`} aria-selected={tab.id === activeId} aria-controls={`panel-${tab.id}`}
      tabIndex={tab.id === activeId ? 0 : -1}
      onClick={() => onChange(tab.id)}
      onKeyDown={event => {
        if (event.key === 'ArrowRight') { event.preventDefault(); moveFrom(index, 1) }
        else if (event.key === 'ArrowLeft') { event.preventDefault(); moveFrom(index, -1) }
      }}
    >{tab.label}</button>)}
  </div>
}
