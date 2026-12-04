export function MiniBars({ values, target, max, width = 110, height = 56, color = 'var(--good)' }: { values: number[]; target: number; max: number; width?: number; height?: number; color?: string }) {
  const bw = (width - (values.length - 1) * 3) / values.length
  const bars = values.map((v, i) => {
    const bh = v / max * (height - 4)
    return <rect key={i} x={(i * (bw + 3)).toFixed(1)} y={(height - bh).toFixed(1)} width={bw.toFixed(1)} height={bh.toFixed(1)} fill={v > target ? 'var(--warn)' : color} />
  })
  const ty = height - target / max * (height - 4)
  return <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true">
    {bars}
    <line x1="0" x2={width} y1={ty.toFixed(1)} y2={ty.toFixed(1)} stroke="var(--ink)" strokeDasharray="3 3" />
  </svg>
}
