import type { StackedSeries } from '../../../data/kpiSample'

export function StackedColumns({ series, labels, width = 620, height = 230, label }: { series: StackedSeries[]; labels: string[]; width?: number; height?: number; label: string }) {
  const l = 30, r = 8, t = 12, b = 26, n = labels.length
  const totals = labels.map((_, i) => series.reduce((sum, s) => sum + s.values[i], 0))
  const max = Math.max(...totals) + 1
  const slot = (width - l - r) / n, bw = slot * 0.62

  const gridLines = [0, 1, 2, 3].map(k => {
    const gv = max * k / 3, gy = t + (1 - gv / max) * (height - t - b)
    return <g key={k}>
      <line x1={l} x2={width - r} y1={gy.toFixed(1)} y2={gy.toFixed(1)} stroke="var(--line)" strokeDasharray="3 4" />
      <text className="kd-svg-t" x={l - 6} y={(gy + 3).toFixed(1)} textAnchor="end">{Math.round(gv)}</text>
    </g>
  })

  const bars: JSX.Element[] = []
  const xLabels: JSX.Element[] = []
  labels.forEach((lab, i) => {
    let y = height - b
    const x = l + i * slot + (slot - bw) / 2
    series.forEach(s => {
      const bh = s.values[i] / max * (height - t - b)
      if (bh > 0) {
        y -= bh
        bars.push(<rect key={`${i}-${s.name}`} x={x.toFixed(1)} y={y.toFixed(1)} width={bw.toFixed(1)} height={bh.toFixed(1)} fill={s.color}><title>{lab} {s.name}: {s.values[i]}</title></rect>)
      }
    })
    if (i % 2 === 0 || i === n - 1) xLabels.push(<text key={i} className="kd-svg-t" x={(x + bw / 2).toFixed(1)} y={height - 8} textAnchor="middle">{lab}</text>)
  })

  return <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>{gridLines}{bars}{xLabels}</svg>
}
