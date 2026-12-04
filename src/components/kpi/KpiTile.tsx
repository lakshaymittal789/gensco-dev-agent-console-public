import type { KpiTileSpec } from '../../data/kpiSample'
import { Icon } from './icons'
import { Ring } from './charts/Ring'
import { ProgressBar } from './charts/ProgressBar'
import { MiniBars } from './charts/MiniBars'
import { Sparkline } from './charts/Sparkline'

function Viz({ viz }: { viz: KpiTileSpec['viz'] }) {
  switch (viz.kind) {
    case 'ring': return <Ring pct={viz.pct} target={viz.target} label={viz.ringLabel} />
    case 'progress': return <ProgressBar pct={viz.pct} target={viz.target} />
    case 'miniBars': return <MiniBars values={viz.values} target={viz.target} max={viz.max} />
    case 'sparkline': return <Sparkline values={viz.values} color={viz.color} />
  }
}

export function KpiTile({ tile }: { tile: KpiTileSpec }) {
  return <article className="kd-tile">
    <div className="kd-art">
      <div className="kd-big">{tile.big}{tile.unit ? <small>{tile.unit}</small> : null}</div>
      <div className="kd-viz"><Viz viz={tile.viz} /></div>
    </div>
    <div className="kd-meta"><Icon name={tile.icon} /><span className="kd-lab">{tile.label}</span></div>
    <div className="kd-sub"><span className={`kd-chip ${tile.status}`}>{tile.statusText}</span><span>{tile.target}</span></div>
  </article>
}
