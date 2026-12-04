export function Sparkline({ values, width = 120, height = 56, color }: { values: number[]; width?: number; height?: number; color: string }) {
  const min = Math.min(...values), max = Math.max(...values), pad = 4, span = (max - min) || 1
  const pts = values.map((v, i) => [pad + i * (width - 2 * pad) / (values.length - 1), height - pad - (v - min) / span * (height - 2 * pad)])
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ')
  const last = pts[pts.length - 1], first = pts[0]
  const area = `${d} L${last[0].toFixed(1)} ${height - pad} L${first[0].toFixed(1)} ${height - pad} Z`
  return <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true">
    <path d={area} fill={color} opacity=".16" /><path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
    <circle cx={last[0].toFixed(1)} cy={last[1].toFixed(1)} r="3.5" fill={color} />
  </svg>
}
