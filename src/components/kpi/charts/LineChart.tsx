interface LineChartProps {
  values: number[]
  labels: string[]
  width?: number
  height?: number
  color?: string
  min?: number
  max?: number
  formatValue?: (v: number) => string
  label: string
}

export function LineChart({ values, labels, width = 620, height = 220, color = 'var(--good)', min = 0, max, formatValue, label }: LineChartProps) {
  const l = 40, r = 12, t = 14, b = 28
  const resolvedMax = max != null ? max : Math.max(...values)
  const span = (resolvedMax - min) || 1
  const X = (i: number) => l + i * (width - l - r) / (values.length - 1)
  const Y = (v: number) => t + (1 - (v - min) / span) * (height - t - b)
  const fmt = formatValue ?? ((v: number) => String(Math.round(v)))

  const gridLines = [0, 1, 2, 3].map(k => {
    const gv = min + span * k / 3, gy = Y(gv)
    return <g key={k}>
      <line x1={l} x2={width - r} y1={gy.toFixed(1)} y2={gy.toFixed(1)} stroke="var(--line)" strokeDasharray="3 4" />
      <text className="kd-svg-t" x={l - 6} y={(gy + 3).toFixed(1)} textAnchor="end">{fmt(gv)}</text>
    </g>
  })

  const d = values.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join(' ')
  const area = `${d} L${X(values.length - 1).toFixed(1)} ${height - b} L${X(0).toFixed(1)} ${height - b} Z`

  const xLabelIndexes = [0, Math.floor((values.length - 1) / 2), values.length - 1]
  const xLabels = xLabelIndexes.map(i => <text key={i} className="kd-svg-t" x={X(i).toFixed(1)} y={height - 8} textAnchor={i === 0 ? 'start' : i === values.length - 1 ? 'end' : 'middle'}>{labels[i]}</text>)

  const dots = values.map((v, i) => <circle key={i} cx={X(i).toFixed(1)} cy={Y(v).toFixed(1)} r="4" fill={color} opacity="0"><title>{labels[i]}: {fmt(v)}</title></circle>)

  return <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
    {gridLines}
    <path d={area} fill={color} opacity=".14" /><path d={d} fill="none" stroke={color} strokeWidth="2.4" strokeLinejoin="round" />
    {xLabels}{dots}
    <circle cx={X(values.length - 1).toFixed(1)} cy={Y(values[values.length - 1]).toFixed(1)} r="4.5" fill={color} />
  </svg>
}
