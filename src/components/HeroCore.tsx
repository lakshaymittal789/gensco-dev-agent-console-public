import { useEffect, useRef } from 'react'

type Mat3 = number[]

function rotX(a: number): Mat3 { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c] }
function rotY(a: number): Mat3 { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c] }
function rotZ(a: number): Mat3 { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1] }
function mul(a: Mat3, b: Mat3): Mat3 {
  const o: Mat3 = new Array(9)
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]
  return o
}

const LIGHT = (() => {
  const lx = -0.45, ly = 0.72, lz = -0.52
  const l = Math.sqrt(lx * lx + ly * ly + lz * lz)
  return { x: lx / l, y: ly / l, z: lz / l }
})()

function readColors() {
  const root = document.documentElement
  const s = getComputedStyle(root)
  const theme = root.getAttribute('data-theme')
  const dark = theme === 'dark' || (theme !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  const get = (name: string, fallback: string) => (s.getPropertyValue(name) || fallback).trim() || fallback
  return { dot: get('--dot', '#2f3047'), mint: get('--mint', '#6fe8a9'), dark }
}

export function HeroCore({ active = false }: { active?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const activeRef = useRef(active)
  useEffect(() => { activeRef.current = active }, [active])

  useEffect(() => {
    const cv = canvas.current
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    let W = 0, H = 0, raf = 0, visible = true, frames = 0, last = 0, tt = 0
    let colors = readColors()
    let M1: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1], M2: Mat3 = M1, M3: Mat3 = M1

    const size = () => {
      const r = cv.getBoundingClientRect()
      W = r.width; H = r.height
      cv.width = Math.max(1, Math.round(W * dpr)); cv.height = Math.max(1, Math.round(H * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      colors = readColors()
    }

    /* signed distance: a tall crystal and two thin orbit rings */
    const map = (x: number, y: number, z: number) => {
      const px = M1[0] * x + M1[1] * y + M1[2] * z, py = (M1[3] * x + M1[4] * y + M1[5] * z) * 0.72, pz = M1[6] * x + M1[7] * y + M1[8] * z
      const d1 = (Math.abs(px) + Math.abs(py) + Math.abs(pz) - 1.05) * 0.5
      const qx = M2[0] * x + M2[1] * y + M2[2] * z, qy = M2[3] * x + M2[4] * y + M2[5] * z, qz = M2[6] * x + M2[7] * y + M2[8] * z
      const a = Math.sqrt(qx * qx + qz * qz) - 1.75
      const d2 = Math.sqrt(a * a + qy * qy) - 0.065
      const rx = M3[0] * x + M3[1] * y + M3[2] * z, ry = M3[3] * x + M3[4] * y + M3[5] * z, rz = M3[6] * x + M3[7] * y + M3[8] * z
      const b = Math.sqrt(rx * rx + rz * rz) - 1.42
      const d3 = Math.sqrt(b * b + ry * ry) - 0.045
      return d1 < d2 ? (d1 < d3 ? d1 : d3) : (d2 < d3 ? d2 : d3)
    }

    const frame = (t: number) => {
      ctx.clearRect(0, 0, W, H)
      const speed = reduced ? 1 : (activeRef.current ? 2.6 : 1)
      const ang = t * 0.32 * speed
      M1 = mul(rotX(0.38), rotY(ang))
      M2 = mul(rotX(1.12), rotZ(0.5 + ang * 0.7))
      M3 = mul(rotZ(-0.9), mul(rotX(0.55), rotY(-ang * 1.3)))

      const cx = W / 2, cy = H / 2, scale = Math.min(W, H) / 2 / 2.05
      const sp = Math.max(5.5, Math.sqrt(W * H / 9500))
      const c45 = 0.7071 * sp, n = Math.ceil(Math.max(W, H) / sp) + 2
      const pulse = reduced ? 1 : 0.75 + 0.25 * Math.sin(t * (activeRef.current ? 5 : 1.8))

      ctx.fillStyle = colors.dot
      ctx.beginPath()
      const edgeDots: number[] = []
      for (let a = -n; a <= n; a++) {
        for (let b = -n; b <= n; b++) {
          const x0 = cx + (a + b) * c45, y0 = cy + (b - a) * c45
          if (x0 < 0 || x0 > W || y0 < 0 || y0 > H) continue
          const ox = (x0 - cx) / scale, oy = -(y0 - cy) / scale
          if (ox * ox + oy * oy > 3.6) continue
          let tz = -2.6, hit = false
          for (let i = 0; i < 46; i++) {
            const d = map(ox, oy, tz)
            if (d < 0.004) { hit = true; break }
            tz += d * 0.92
            if (tz > 2.6) break
          }
          if (!hit) continue
          const e = 0.012
          let nx = map(ox + e, oy, tz) - map(ox - e, oy, tz)
          let ny = map(ox, oy + e, tz) - map(ox, oy - e, tz)
          let nz = map(ox, oy, tz + e) - map(ox, oy, tz - e)
          const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
          nx /= nl; ny /= nl; nz /= nl
          const diff = Math.max(0, nx * LIGHT.x + ny * LIGHT.y + nz * LIGHT.z)
          const lum = 0.16 + 0.84 * diff
          let fres = 1 + nz
          if (fres < 0) fres = 0; if (fres > 1) fres = 1
          const wave = reduced ? 1 : 1 + 0.12 * Math.sin(y0 * 0.05 - t * 1.4 * speed)
          const tone = colors.dark ? lum : (1 - lum)
          const r = sp * 0.56 * Math.pow(tone, 0.85) * wave
          if (fres > 0.74) {
            edgeDots.push(x0, y0, sp * 0.5)
          } else if (r > 0.5) {
            ctx.moveTo(x0 + r, y0); ctx.arc(x0, y0, r, 0, Math.PI * 2)
          }
        }
      }
      ctx.fill()

      /* neon: dots at the silhouette and on the thin rings */
      if (edgeDots.length) {
        ctx.save()
        ctx.fillStyle = colors.mint; ctx.shadowColor = colors.mint
        ctx.beginPath()
        for (let k = 0; k < edgeDots.length; k += 3) { ctx.moveTo(edgeDots[k] + edgeDots[k + 2], edgeDots[k + 1]); ctx.arc(edgeDots[k], edgeDots[k + 1], edgeDots[k + 2], 0, Math.PI * 2) }
        ctx.shadowBlur = 26 * pulse; ctx.globalAlpha = 0.5; ctx.fill()
        ctx.shadowBlur = 10 * pulse; ctx.globalAlpha = 0.9; ctx.fill()
        ctx.shadowBlur = 0; ctx.globalAlpha = 1; ctx.fill()
        ctx.restore()
      }
    }

    const loop = (ms: number) => {
      if (!visible) { raf = 0; return }
      const dt = last ? Math.min((ms - last) / 1000, 0.1) : 0
      last = ms; tt += dt
      frames++; if (frames % 120 === 0) colors = readColors()
      frame(tt)
      raf = requestAnimationFrame(loop)
    }
    const start = () => {
      if (reduced) { frame(2.2); return }
      if (!raf && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(loop) }
    }

    size(); start()
    const onResize = () => { size(); if (reduced) frame(2.2) }
    window.addEventListener('resize', onResize)
    const onVisibility = () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0 } else { start() } }
    document.addEventListener('visibilitychange', onVisibility)
    const scheme = window.matchMedia('(prefers-color-scheme: dark)')
    const onScheme = () => { colors = readColors(); if (reduced) frame(2.2) }
    scheme.addEventListener?.('change', onScheme)

    let io: IntersectionObserver | null = null
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(entries => { visible = entries[0]?.isIntersecting ?? true; if (visible) start() })
      io.observe(cv)
    }

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', onVisibility)
      scheme.removeEventListener?.('change', onScheme)
      io?.disconnect()
    }
  }, [])

  return <canvas ref={canvas} aria-label="A large halftone crystal at the center of two glowing orbit rings, representing the agent core" role="img" />
}
