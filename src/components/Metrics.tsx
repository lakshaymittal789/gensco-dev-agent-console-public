import { BAR_VALUES, INITIAL_METRICS } from '../data/mock'

export function Metrics({ runs }: { runs: number }) {
  const w = 600, h = 150, bw = 34, gap = (w - BAR_VALUES.length * bw) / (BAR_VALUES.length + 1)
  return <section className="dark pad" id="metrics"><div className="wrap rail"><div className="sec-head"><div><div className="tag">[ METRICS ]</div><h2 style={{ marginTop: 12 }}>Measured, not claimed.</h2><p>Sample numbers for the demo. In the POC these come from GitHub Actions and the run log.</p></div></div>
    <div className="metrics">{[[runs, 'agent runs'], [INITIAL_METRICS.built, 'branches built without manual edits'], [INITIAL_METRICS.tests, 'QA Agent tests passing at PR open'], [INITIAL_METRICS.cost, 'average model cost per story']].map(([value, label], index) => <div className="metric" data-reveal key={label} style={{ ['--reveal-delay' as string]: `${index * 55}ms` }}><b>{value}</b><span>{label}</span></div>)}</div>
    <div className="bars" data-reveal><h3>Last 12 runs: review comments per pull request</h3><svg viewBox="0 0 600 150" preserveAspectRatio="none" role="img" aria-label="Bar chart of review comments per pull request across the last 12 runs"><line x1="0" y1={h-20} x2={w} y2={h-20} stroke="#8d92b8" strokeOpacity=".5"/>{BAR_VALUES.map((value, index) => { const bh = value * 22, x = gap + index * (bw + gap), y = h - 20 - bh; return <g key={index}><rect x={x} y={y} width={bw} height={bh} fill={value <= 3 ? '#6fe8a9' : '#f5c451'}/><text x={x+bw/2} y={y-5} fill="#b4b7c9" fontSize="11" textAnchor="middle" fontFamily="monospace">{value}</text></g> })}</svg></div>
  </div></section>
}
