export function ProgressBar({ pct, target, width = 150 }: { pct: number; target: number; width?: number }) {
  const tx = target / 100 * width
  return <svg viewBox={`0 0 ${width} 30`} width={width} height="30" aria-hidden="true">
    <rect x="0" y="12" width={width} height="10" fill="var(--grid)" /><rect x="0" y="12" width={(pct / 100 * width).toFixed(1)} height="10" fill="var(--good)" />
    <line x1={tx} y1="6" x2={tx} y2="28" stroke="var(--ink)" strokeWidth="2" />
  </svg>
}
