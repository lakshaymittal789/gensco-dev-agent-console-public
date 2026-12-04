import { useEffect, useRef, useState } from 'react'
import { HeroCore } from './HeroCore'
import { AgentStrip, type AgentName, type AgentState } from './AgentStrip'

const ORDER: AgentName[] = ['planner', 'coder', 'tester', 'reviewer']
const IDLE_STATES: Record<AgentName, AgentState> = { planner: 'idle', coder: 'idle', tester: 'idle', reviewer: 'idle' }
const DONE_STATES: Record<AgentName, AgentState> = { planner: 'done', coder: 'done', tester: 'done', reviewer: 'done' }
const DEFAULT_NOTE = 'Four agents. One human approval per pull request.'

export function WireframeGlobe() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = canvas.current
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return
    let width = 0, height = 0, rotation = 0, frame = 0
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const size = () => {
      const rect = cv.getBoundingClientRect(); width = rect.width; height = rect.height
      cv.width = Math.round(width * dpr); cv.height = Math.round(height * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); draw()
    }
    const plane = (cx: number, y: number, topW: number, botW: number, hgt: number, rows: number, cols: number, color: string) => {
      ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.beginPath()
      for (let r = 0; r <= rows; r++) { const t = r / rows, yy = y + t * hgt, w = topW + (botW - topW) * t; ctx.moveTo(cx - w / 2, yy); ctx.lineTo(cx + w / 2, yy) }
      for (let c = 0; c <= cols; c++) { const u = c / cols - .5; ctx.moveTo(cx + u * topW, y); ctx.lineTo(cx + u * botW, y + hgt) }
      ctx.stroke()
    }
    const draw = () => {
      ctx.clearRect(0, 0, width, height)
      const cx = width / 2, cy = height / 2, s = Math.min(width, height)
      ctx.strokeStyle = 'rgba(141,146,184,.28)'; ctx.lineWidth = 1
      for (let x = 0; x <= width; x += 28) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke() }
      for (let y = 0; y <= height; y += 28) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke() }
      plane(cx, cy - s * .46, s * .34, s * .7, s * .2, 4, 10, 'rgba(111,232,169,.55)')
      plane(cx, cy - s * .30, s * .42, s * .72, s * .1, 3, 10, 'rgba(111,232,169,.35)')
      plane(cx, cy + s * .2, s * .72, s * .34, s * .2, 4, 10, 'rgba(111,232,169,.55)')
      plane(cx, cy + s * .4, s * .34, s * .5, s * .08, 2, 10, 'rgba(111,232,169,.3)')
      const bw = s * .34, bh = s * .3, bx = cx - bw / 2, by = cy - bh / 2
      ctx.fillStyle = '#5b7cf5'; ctx.fillRect(bx, by, bw, bh)
      const radius = Math.min(bw, bh) * .42
      ctx.strokeStyle = 'rgba(244,239,107,.95)'; ctx.lineWidth = 1
      for (let i = 0; i < 9; i++) { const a = rotation + i * Math.PI / 9; ctx.beginPath(); ctx.ellipse(cx, cy, Math.max(Math.abs(Math.cos(a)) * radius, .5), radius, 0, 0, Math.PI * 2); ctx.stroke() }
      for (let j = -3; j <= 3; j++) { const yy = j / 4 * radius, rr = Math.sqrt(Math.max(radius * radius - yy * yy, 0)); ctx.beginPath(); ctx.ellipse(cx, cy + yy, rr, rr * .22, 0, 0, Math.PI * 2); ctx.stroke() }
      ctx.fillStyle = '#f4ef6b'; [[bx, by], [bx + bw, by], [bx, by + bh], [bx + bw, by + bh]].forEach(([x, y]) => ctx.fillRect(x - 6, y - 6, 12, 12))
      ctx.fillStyle = '#f3a8f0'; ctx.fillRect(cx - bw * .95, cy - bh * .95, 13, 13); ctx.fillRect(cx + bw * .8, cy + bh * .85, 13, 13)
      ctx.strokeStyle = 'rgba(111,232,169,.55)'; [[.30, .35, bx, cy - bh * .18], [.30, .49, bx, cy + bh * .18], [.70, .35, bx + bw, cy - bh * .18], [.70, .49, bx + bw, cy + bh * .18]].forEach(([x, y, tx, ty]) => { ctx.beginPath(); ctx.moveTo(x * width, y * height + 8); ctx.lineTo(tx, ty); ctx.stroke() })
    }
    const loop = () => { rotation += .012; draw(); if (!reduced) frame = requestAnimationFrame(loop) }
    size(); if (!reduced) frame = requestAnimationFrame(loop)
    window.addEventListener('resize', size)
    return () => { cancelAnimationFrame(frame); window.removeEventListener('resize', size) }
  }, [])
  return <canvas ref={canvas} aria-label="Animated wireframe of agents working around a central code block" role="img" />
}

export function Hero() {
  const [active, setActive] = useState(false)
  const [agentStates, setAgentStates] = useState<Record<AgentName, AgentState>>(IDLE_STATES)
  const [note, setNote] = useState(DEFAULT_NOTE)
  const timers = useRef<number[]>([])

  useEffect(() => () => { timers.current.forEach(window.clearTimeout) }, [])

  const runDemo = () => {
    timers.current.forEach(window.clearTimeout)
    timers.current = []
    setAgentStates(IDLE_STATES)
    setActive(true)
    setNote('Agents at work...')
    ORDER.forEach((_name, i) => {
      const id = window.setTimeout(() => {
        setAgentStates(() => {
          const next = { ...IDLE_STATES }
          ORDER.forEach((n, j) => { next[n] = j < i ? 'done' : j === i ? 'on' : 'idle' })
          return next
        })
      }, 500 + i * 1500)
      timers.current.push(id)
    })
    const finalId = window.setTimeout(() => {
      setAgentStates(DONE_STATES)
      setActive(false)
      setNote('Pull request ready. A human reviews and approves it.')
    }, 500 + ORDER.length * 1500)
    timers.current.push(finalId)
  }

  return <section className="hero light"><div className="wrap rail">
    <i className="reg" style={{ left: -9, top: -9 }} /><i className="reg" style={{ right: -9, top: -9 }} />
    <div className="hero-copy"><div className="tag" data-reveal style={{ ['--reveal-delay' as string]: '0ms' }}>[ DEVELOPMENT LIFECYCLE AGENT ]</div><h1 data-reveal style={{ marginTop: 18, ['--reveal-delay' as string]: '70ms' }}>A small team that <span className="hero-highlight">ships like a big one.</span></h1>
      <p className="lede" data-reveal style={{ ['--reveal-delay' as string]: '140ms' }}>AI agents that plan, code, test and review, so your engineers can focus on the work that matters. Every change still gets a human sign&#8209;off.</p>
      <div className="hero-actions" data-reveal style={{ ['--reveal-delay' as string]: '210ms' }}><a className="btn" href="#pr">See a pull request</a><button className="btn mint" type="button" onClick={runDemo}>Send a story</button></div><a className="hero-note" data-reveal style={{ ['--reveal-delay' as string]: '260ms' }} href="#run">watch the six stages run</a>
      <AgentStrip states={agentStates} note={note} />
    </div>
    <div className="art" data-reveal style={{ ['--reveal-delay' as string]: '120ms' }}>
      <HeroCore active={active} />
      <span className="cap tl">[ Agent core ]</span>
      <span className="cap br">04 agents &middot; <b>human approval required</b></span>
    </div>
  </div></section>
}
