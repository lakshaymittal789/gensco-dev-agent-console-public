import type { AnswerResult } from '../../api/ask'
import { HBars } from './charts/HBars'
import { LineChart } from './charts/LineChart'

export function AnswerCard({ result }: { result: AnswerResult }) {
  return <div className="kd-answer" role="status" aria-live="polite">
    <div className="q">{result.questionLabel}</div>
    <h3>{result.title}</h3>
    <p>{result.text}</p>
    {result.chart?.kind === 'hbars' && <HBars rows={result.chart.rows} />}
    {result.chart?.kind === 'line' && <LineChart values={result.chart.values} labels={result.chart.labels} color={result.chart.color} label={result.title} />}
    {result.simulated && <div className="sim">Simulated answer from sample data. A live version would query the client&rsquo;s own data source.</div>}
  </div>
}
