import type { DevAgentKpiData } from '../../data/kpiSample'
import { KpiTile } from './KpiTile'
import { StackedColumns } from './charts/StackedColumns'
import { LineChart } from './charts/LineChart'
import { HBars } from './charts/HBars'
import { Ring } from './charts/Ring'
import { RunsTable } from './RunsTable'

export function DevAgentDashboard({ data }: { data: DevAgentKpiData }) {
  return <>
    <div className="dark kd-band"><div className="wrap">
      <div className="tag">[ DEV AGENT KPIs ]</div>
      <h2>Measured against the scope of work.</h2>
      <p>Each number maps to a success measure agreed for the proof of concept. Targets are shown next to every result.</p>
    </div></div>
    <div className="kd-body"><div className="wrap">
      <div className="kd-sec-label">Success measures</div>
      <div className="kd-tiles">{data.tiles.map(tile => <KpiTile tile={tile} key={tile.label} />)}</div>

      <div className="kd-row two">
        <div className="kd-card">
          <h3>Agent runs per day</h3>
          <div className="kd-hint">LAST 14 DAYS &middot; BY BUILD OUTCOME</div>
          <StackedColumns series={data.runsByDay.series} labels={data.runsByDay.days} label="Stacked columns of agent runs per day for the last 14 days, split by build outcome" />
          <div className="kd-legend">
            <span><i style={{ background: 'var(--good)' }} />Built clean</span>
            <span><i style={{ background: 'var(--warn)' }} />Fixed by agent on retry</span>
            <span><i style={{ background: 'var(--bad)' }} />Needed a human</span>
          </div>
        </div>
        <div className="kd-card">
          <h3>Stage funnel</h3>
          <div className="kd-hint">SHARE OF RUNS REACHING EACH STAGE</div>
          <HBars rows={data.stageFunnel} max={100} formatValue={v => `${v}%`} />
        </div>
      </div>

      <div className="kd-row even">
        <div className="kd-card">
          <h3>Cost per story</h3>
          <div className="kd-hint">MODEL COST IN USD &middot; LAST 14 RUNS</div>
          <LineChart values={data.costPerStory.values} labels={data.costPerStory.labels} min={0.5} max={1} color="var(--blue)" formatValue={v => `$${v.toFixed(2)}`} label="Line chart of model cost per story over the last 14 runs, trending from 92 cents to 71 cents" />
        </div>
        <div className="kd-card">
          <h3>Self-fix rate</h3>
          <div className="kd-hint">FAILED BUILDS THE AGENT FIXED ON RETRY</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
            <Ring pct={data.selfFix.pct} size={120} label={`${data.selfFix.pct} percent of failed builds fixed by the agent`} />
            <div><div className="kd-big" style={{ fontSize: 44 }}>{data.selfFix.pct}<small>%</small></div><p style={{ margin: '8px 0 0', maxWidth: '30ch' }}>{data.selfFix.note}</p></div>
          </div>
        </div>
      </div>

      <div className="kd-card" style={{ marginTop: 20 }}>
        <h3>Recent runs</h3>
        <div className="kd-hint">EVERY PULL REQUEST WAITS FOR A HUMAN DECISION</div>
        <div className="kd-scroll"><RunsTable runs={data.recentRuns} /></div>
      </div>

      <p className="kd-foot">{data.footnote}</p>
    </div></div>
  </>
}
