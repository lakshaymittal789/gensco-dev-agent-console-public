import { useScrolled } from '../hooks/useScrolled'

interface TopNavProps {
  variant: 'landing' | 'console'
  enabled?: boolean
  onToggle?: () => void
  onLaunch?: () => void
  onSignOut?: () => void
}

export function TopNav({ variant, enabled, onToggle, onLaunch, onSignOut }: TopNavProps) {
  const scrolled = useScrolled()
  return <>
    <div className="banner"><b>POC DEMO</b> &nbsp;</div>
    <header className={`nav${scrolled ? ' scrolled' : ''}`}><div className="nav-in">
      <a className="brand-lockup" href="#top" aria-label="Netsmartz Dev Agent Console home">
        <span className="brand-image-wrap"><img className="brand-image" src="/netsmartz-logo.jpg" alt="Netsmartz" /></span>
        <span className="brand-divider" aria-hidden="true" />
        <span className="brand-product">Dev Agent<br/><small>CONSOLE · POC</small></span>
      </a>
      {variant === 'landing'
        ? <>
          <nav className="nav-links" aria-label="Sections"><a href="#why">Why</a><a href="#how">How it works</a><a href="/kpis">KPI Dashboard</a></nav>
          <button className="btn mint sm nav-cta" onClick={onLaunch}>Launch console</button>
        </>
        : <>
          <nav className="nav-links" aria-label="Sections"><a href="#why">Why</a><a href="#stories">Stories</a><a href="#run">Run</a><a href="#dashboard">Dashboard</a><a href="#pr">PR</a><a href="#metrics">Metrics</a><a href="/kpis">KPIs</a></nav>
          <div className="kill"><span id="killLabel">{enabled ? 'Enabled' : 'Disabled'}</span><button className="switch" id="kill" role="switch" aria-checked={enabled} aria-label={`Agent ${enabled ? 'enabled' : 'disabled'}`} onClick={onToggle} /></div>
          <button className="sign-out" type="button" onClick={onSignOut}>Sign out</button>
        </>}
    </div></header>
  </>
}
