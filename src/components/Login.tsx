import { useState } from 'react'
import { WireframeGlobe } from './Hero'
import { useReveal } from '../hooks/useReveal'

interface LoginProps { onLogin: (email: string) => void; onBack: () => void }

const TILE_SIZES = ['sm', 'md', 'lg', 'md', 'sm'] as const

export function Login({ onLogin, onBack }: LoginProps) {
  useReveal([])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!email.trim() || !password.trim()) { setError('Enter an email and password to continue.'); return }
    setError(''); setBusy(true)
    window.setTimeout(() => onLogin(email.trim()), 450)
  }

  return <section className="login-section"><div className="login-split">
    <div className="login-form-pane">
      <div className="login-panel" data-reveal>
        <div className="tag">[ AGENT CONSOLE ]</div>
        <h2 style={{ marginTop: 12 }}>Sign in to run the agent.</h2>
        <p className="login-note">Demo login &mdash; any email and password gets you in.</p>
        <form onSubmit={submit} noValidate>
          <label htmlFor="loginEmail">Email</label>
          <input id="loginEmail" type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@company.com" />
          <label htmlFor="loginPassword">Password</label>
          <input id="loginPassword" type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} placeholder="••••••••" />
          {error ? <p className="login-error" role="alert">{error}</p> : null}
          <button className="btn mint" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Enter console'}</button>
        </form>
        <button className="login-back" type="button" onClick={onBack}>&larr; Back to overview</button>
      </div>
    </div>
    <div className="login-art-pane" aria-hidden="true">
      <div className="login-art-lattice" />
      <div className="login-globes">{TILE_SIZES.map((size, index) => <div className={`login-globe-tile ${size}`} key={index}><WireframeGlobe /></div>)}</div>
      <div className="login-art-caption">The Netsmartz<br />Agent System</div>
    </div>
  </div></section>
}
