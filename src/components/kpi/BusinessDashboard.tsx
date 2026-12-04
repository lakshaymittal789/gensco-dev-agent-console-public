import type { BusinessKpiData } from '../../data/kpiSample'
import { KpiTile } from './KpiTile'
import { LineChart } from './charts/LineChart'
import { HBars } from './charts/HBars'
import { PromptBar } from './PromptBar'

export function BusinessDashboard({ data }: { data: BusinessKpiData }) {
  return <>
    <div className="dark kd-band"><div className="wrap">
      <div className="tag">[ BUSINESS DATA ]</div>
      <h2>Ask a question. See the answer.</h2>
      <p>A view for the product management team: requests across products, part numbers and customers. The prompt bar below is a simulated demo.</p>
    </div></div>
    <div className="kd-body"><div className="wrap">
      <PromptBar />

      <div className="kd-sec-label" style={{ marginTop: 36 }}>This month</div>
      <div className="kd-tiles">{data.tiles.map(tile => <KpiTile tile={tile} key={tile.label} />)}</div>

      <div className="kd-row two">
        <div className="kd-card">
          <h3>Top part numbers</h3>
          <div className="kd-hint">REQUESTS THIS MONTH</div>
          <HBars rows={data.topParts} />
        </div>
        <div className="kd-card">
          <h3>Requests by category</h3>
          <div className="kd-hint">SHARE OF ALL REQUESTS</div>
          <HBars rows={data.requestsByCategory} formatValue={v => `${Math.round(v / data.totalRequestsThisMonth * 100)}%`} />
        </div>
      </div>

      <div className="kd-row two">
        <div className="kd-card">
          <h3>Requests over time</h3>
          <div className="kd-hint">LAST 30 DAYS &middot; WEEKENDS DIP</div>
          <LineChart values={data.requestTrend.values} labels={data.requestTrend.labels} color="var(--good)" label="Line chart of daily customer requests over the last 30 days, with a dip on weekends" />
        </div>
        <div className="kd-card">
          <h3>Open requests by age</h3>
          <div className="kd-hint">213 OPEN IN TOTAL</div>
          <HBars rows={data.openByAge} />
        </div>
      </div>

      <div className="kd-row even">
        <div className="kd-card">
          <h3>Requests by region</h3>
          <div className="kd-hint">THIS MONTH</div>
          <HBars rows={data.byRegion} />
        </div>
        <div className="kd-card">
          <h3>Top accounts</h3>
          <div className="kd-hint">REQUEST VOLUME AND RESPONSE TIME</div>
          <div className="kd-scroll"><table className="kd-tbl">
            <thead><tr><th>Account</th><th className="num">Requests</th><th className="num">Avg response</th></tr></thead>
            <tbody>{data.topAccounts.map(a => <tr key={a.account}><td>{a.account}</td><td className="num">{a.requests}</td><td className="num">{a.avgResponse}</td></tr>)}</tbody>
          </table></div>
        </div>
      </div>

      <p className="kd-foot">{data.footnote}</p>
    </div></div>
  </>
}
