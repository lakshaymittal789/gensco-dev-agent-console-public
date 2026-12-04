import type { HBarRow } from '../../../data/kpiSample'

const defaultFormat = (v: number) => v.toLocaleString('en-US')

export function HBars({ rows, max, formatValue = defaultFormat }: { rows: HBarRow[]; max?: number; formatValue?: (v: number) => string }) {
  const resolvedMax = max ?? Math.max(...rows.map(r => r.value))
  return <div className="kd-hbars">
    {rows.map(row => <div className="kd-hb" key={row.label}>
      <span className="n" title={row.label}>{row.label}</span>
      <span className="tr"><span className="fl" style={{ width: `${(row.value / resolvedMax * 100).toFixed(1)}%`, background: row.color }} /></span>
      <span className="v">{formatValue(row.value)}</span>
    </div>)}
  </div>
}
