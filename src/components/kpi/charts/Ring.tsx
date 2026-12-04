export function Ring({ pct, target, size = 84, label }: { pct: number; target?: number; size?: number; label: string }) {
  const r = size / 2 - 8, c = 2 * Math.PI * r, cx = size / 2
  const tick = target != null ? (() => {
    const ang = target / 100 * 2 * Math.PI - Math.PI / 2
    return <line x1={(cx + Math.cos(ang) * (r - 7)).toFixed(1)} y1={(cx + Math.sin(ang) * (r - 7)).toFixed(1)} x2={(cx + Math.cos(ang) * (r + 7)).toFixed(1)} y2={(cx + Math.sin(ang) * (r + 7)).toFixed(1)} stroke="var(--ink)" strokeWidth="2" />
  })() : null
  return <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={label}>
    <circle cx={cx} cy={cx} r={r} fill="none" stroke="var(--line)" strokeWidth="9" />
    <circle cx={cx} cy={cx} r={r} fill="none" stroke="var(--good)" strokeWidth="9" strokeDasharray={`${(c * pct / 100).toFixed(1)} ${c.toFixed(1)}`} transform={`rotate(-90 ${cx} ${cx})`} />
    {tick}
  </svg>
}
