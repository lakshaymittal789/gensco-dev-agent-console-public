const WIDTH = 1200
const HEIGHT = 420
const LINE_COUNT = 13

function dunePoints(baseline: number, hillHeight: number, rippleAmp: number, phase: number) {
  const steps = 72
  const points: string[] = []
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * WIDTH
    const hill = Math.pow(Math.sin((Math.PI * i) / steps), 1.4) * hillHeight
    const ripple = Math.sin((i / steps) * Math.PI * 7 + phase) * rippleAmp
    points.push(`${x.toFixed(1)},${(baseline - hill + ripple).toFixed(1)}`)
  }
  return points.join(' ')
}

const LINES = Array.from({ length: LINE_COUNT }, (_, i) => {
  const t = i / (LINE_COUNT - 1)
  return { baseline: HEIGHT * (0.42 + t * 0.46), hillHeight: 150 - t * 70, points: dunePoints(HEIGHT * (0.42 + t * 0.46), 150 - t * 70, 6 + t * 4, i * 0.7) }
})

const NEON_BOXES: { top: string; left: string; variant: 'pink' | 'purple' | 'yellow'; duration: number }[] = [
  { top: '30%', left: '20%', variant: 'purple', duration: 9 },
  { top: '46%', left: '38%', variant: 'pink', duration: 11 },
  { top: '58%', left: '58%', variant: 'yellow', duration: 8.5 },
  { top: '36%', left: '72%', variant: 'pink', duration: 10.5 },
  { top: '62%', left: '86%', variant: 'purple', duration: 12 },
]

function NeonBox({ top, left, variant, duration }: { top: string; left: string; variant: string; duration: number }) {
  return <div className={`neon-box neon-${variant}`} style={{ top, left, animationDuration: `${duration}s` }} aria-hidden="true"><span /><span /><span /></div>
}

const SIDE_WORDS = ['AUTOMATIC', 'TESTGEN', 'AUTOMATIC', 'RETRY', 'AUTOMATIC', 'TESTGEN']

export function TestWave({ onLaunch }: { onLaunch: () => void }) {
  return <section className="light pad test-wave-section" id="testing"><div className="wrap rail">
    <div className="sec-head"><div><div className="tag" data-reveal>[ QA AGENT ]</div><h2 data-reveal style={{ marginTop: 12 }}>Tests run automatically, every time.</h2><p data-reveal>A dedicated QA Agent writes the test suite from the acceptance criteria, runs the pipeline, retries failures up to three times, and only opens a pull request once everything is green.</p>
      <button className="btn" data-reveal style={{ marginTop: 22 }} onClick={onLaunch}>Watch it run</button></div></div>
    <div className="test-wave-art" data-reveal>
      <div className="test-wave-side left" aria-hidden="true">{SIDE_WORDS.map((word, i) => <span key={i}>{word}</span>)}</div>
      <div className="test-wave-side right" aria-hidden="true">{Array.from({ length: 16 }, (_, i) => <span className="test-wave-bar" key={i} />)}</div>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
        <g className="test-wave-lines">{LINES.map((line, i) => <polyline key={i} points={line.points} fill="none" stroke="var(--blue)" strokeOpacity={0.18 + (i / LINE_COUNT) * 0.5} strokeWidth="1.4" />)}</g>
      </svg>
      {NEON_BOXES.map((box, i) => <NeonBox key={i} {...box} />)}
    </div>
    <div className="how-marquee" aria-hidden="true"><div className="how-marquee-track">
      {Array.from({ length: 3 }, () => ['TEST', 'RUN', 'RETRY', 'REVIEW']).flat().map((word, i) => <span key={i}>{word}</span>)}
    </div></div>
  </div></section>
}
