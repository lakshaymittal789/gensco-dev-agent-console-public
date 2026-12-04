export type TileStatus = 'good' | 'watch' | 'info'
export type IconName = 'bolt' | 'branch' | 'check' | 'shield' | 'chat' | 'clock' | 'coin' | 'list' | 'inbox'

export type TileViz =
  | { kind: 'ring'; pct: number; target?: number; ringLabel: string }
  | { kind: 'progress'; pct: number; target: number }
  | { kind: 'miniBars'; values: number[]; target: number; max: number }
  | { kind: 'sparkline'; values: number[]; color: string }

export interface KpiTileSpec {
  big: string
  unit?: string
  viz: TileViz
  icon: IconName
  label: string
  status: TileStatus
  statusText: string
  target: string
}

export interface HBarRow { label: string; value: number; color?: string }
export interface StackedSeries { name: string; color: string; values: number[] }
export interface RunRow { story: string; title: string; stages: string; tests: string; comments: number; cost: string; decision: 'Approved' | 'Changes requested' | 'Pending review' }
export interface AccountRow { account: string; requests: number; avgResponse: string }

export interface DevAgentKpiData {
  tiles: KpiTileSpec[]
  runsByDay: { days: string[]; series: StackedSeries[] }
  stageFunnel: HBarRow[]
  costPerStory: { values: number[]; labels: string[] }
  selfFix: { pct: number; fixed: number; total: number; note: string }
  recentRuns: RunRow[]
  footnote: string
}

export interface BusinessKpiData {
  tiles: KpiTileSpec[]
  topParts: HBarRow[]
  requestsByCategory: HBarRow[]
  totalRequestsThisMonth: number
  requestTrend: { values: number[]; labels: string[] }
  openByAge: HBarRow[]
  byRegion: HBarRow[]
  topAccounts: AccountRow[]
  footnote: string
}

export type AnswerChart =
  | { kind: 'hbars'; rows: HBarRow[] }
  | { kind: 'line'; values: number[]; labels: string[]; color: string }

export interface PromptAnswer {
  question: string
  keywords: string[]
  title: string
  text: string
  chart: AnswerChart
}

const reviewComments = [4, 3, 3, 3, 2, 4, 3, 3, 4, 4, 3, 3]
const cycleTime = [52, 49, 47, 45, 44, 41, 43, 40, 39, 38, 38, 36, 38]
const costPerStoryValues = [0.92, 0.88, 0.84, 0.81, 0.79, 0.77, 0.74, 0.76, 0.72, 0.70, 0.69, 0.71, 0.68, 0.71]
const runDays = Array.from({ length: 14 }, (_, i) => String(i + 1))
const runLabels = Array.from({ length: 14 }, (_, i) => `Run ${i + 1}`)

export const DEV_AGENT_KPIS: DevAgentKpiData = {
  tiles: [
    { big: '58', unit: '%', viz: { kind: 'ring', pct: 58, target: 50, ringLabel: '58 percent effort saved against a 50 percent target' }, icon: 'bolt', label: 'Developer effort saved per story', status: 'good', statusText: 'On target', target: 'Target 50% or more' },
    { big: '86', unit: '%', viz: { kind: 'progress', pct: 86, target: 80 }, icon: 'branch', label: 'Branches that build without manual edits', status: 'good', statusText: 'On target', target: 'Target 80% or more' },
    { big: '92', unit: '%', viz: { kind: 'progress', pct: 92, target: 90 }, icon: 'check', label: 'Generated tests passing at PR open', status: 'good', statusText: 'On target', target: 'Target 90% or more' },
    { big: '3.2', viz: { kind: 'miniBars', values: reviewComments, target: 3, max: 5 }, icon: 'chat', label: 'Review comments per pull request', status: 'watch', statusText: 'Watch', target: 'Target 3 or fewer' },
    { big: '100', unit: '%', viz: { kind: 'progress', pct: 100, target: 100 }, icon: 'list', label: 'Acceptance criteria traced to a task and a test', status: 'good', statusText: 'On target', target: 'Target 100%' },
    { big: '100', unit: '%', viz: { kind: 'progress', pct: 100, target: 100 }, icon: 'shield', label: 'PRs labeled, linked and human-approved', status: 'good', statusText: 'On target', target: 'Target 100%' },
    { big: '38', unit: 'min', viz: { kind: 'sparkline', values: cycleTime, color: 'var(--blue)' }, icon: 'clock', label: 'Story-to-PR cycle time', status: 'info', statusText: 'Tracking', target: 'Trend over 13 runs' },
    { big: '$0.71', viz: { kind: 'sparkline', values: costPerStoryValues, color: 'var(--blue)' }, icon: 'coin', label: 'Model cost per story', status: 'info', statusText: 'Tracking', target: 'About 61k tokens' },
  ],
  runsByDay: {
    days: runDays,
    series: [
      { name: 'Built clean', color: 'var(--good)', values: [2, 3, 2, 4, 3, 1, 0, 3, 4, 3, 5, 4, 2, 1] },
      { name: 'Fixed by agent on retry', color: 'var(--warn)', values: [1, 0, 1, 1, 1, 0, 0, 1, 1, 0, 1, 1, 0, 0] },
      { name: 'Needed a human', color: 'var(--bad)', values: [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0] },
    ],
  },
  stageFunnel: [
    { label: 'Story analysis', value: 100 }, { label: 'Task planning', value: 97 }, { label: 'Repo context', value: 97 },
    { label: 'Code generation', value: 93 }, { label: 'Tests', value: 88 }, { label: 'Pull request', value: 86 },
  ],
  costPerStory: { values: costPerStoryValues, labels: runLabels },
  selfFix: { pct: 75, fixed: 9, total: 12, note: '9 of 12 failed builds were fixed by the agent within three retries. The other 3 went to a developer.' },
  recentRuns: [
    { story: 'AB#2417', title: 'Generate and validate session tokens', stages: '6 / 6', tests: '10 / 10', comments: 2, cost: '$0.71', decision: 'Approved' },
    { story: 'AB#2412', title: 'Add retry to report export job', stages: '6 / 6', tests: '8 / 8', comments: 3, cost: '$0.64', decision: 'Approved' },
    { story: 'AB#2409', title: 'Directory lookup for group membership', stages: '6 / 6', tests: '12 / 12', comments: 4, cost: '$0.88', decision: 'Changes requested' },
    { story: 'AB#2403', title: 'Validate upload file names', stages: '6 / 6', tests: '7 / 7', comments: 2, cost: '$0.52', decision: 'Approved' },
    { story: 'AB#2421', title: 'Fix export failing on empty date range', stages: '6 / 6', tests: '6 / 6', comments: 1, cost: '$0.39', decision: 'Pending review' },
    { story: 'AB#2398', title: 'Normalize phone number formats', stages: '5 / 6', tests: '9 / 11', comments: 5, cost: '$0.93', decision: 'Changes requested' },
  ],
  footnote: 'In the proof of concept these values come from Azure Pipelines, Azure DevOps and the agent run log, with token and cost telemetry in Application Insights.',
}

const topParts: HBarRow[] = [
  { label: 'PN-48210', value: 142 }, { label: 'PN-31877', value: 121 }, { label: 'PN-20456', value: 104 }, { label: 'PN-77302', value: 93 },
  { label: 'PN-15590', value: 88 }, { label: 'PN-62041', value: 76 }, { label: 'PN-39918', value: 64 }, { label: 'PN-84475', value: 51 },
]
const requestTrendValues = [38, 41, 45, 47, 52, 22, 18, 40, 44, 46, 49, 51, 24, 19, 42, 45, 48, 50, 53, 26, 21, 44, 47, 49, 52, 55, 27, 22, 46, 48]
const trendLabels = Array.from({ length: 30 }, (_, i) => `Day ${i + 1}`)
const openByAge: HBarRow[] = [
  { label: '0 to 2 days', value: 97, color: 'var(--good)' },
  { label: '3 to 7 days', value: 75, color: 'var(--good)' },
  { label: '8 to 14 days', value: 28, color: 'var(--warn)' },
  { label: '15+ days', value: 13, color: 'var(--bad)' },
]
const byRegion: HBarRow[] = [
  { label: 'West', value: 412, color: 'var(--blue)' }, { label: 'Southwest', value: 298, color: 'var(--blue)' },
  { label: 'Midwest', value: 241, color: 'var(--blue)' }, { label: 'South', value: 156, color: 'var(--blue)' }, { label: 'East', value: 104, color: 'var(--blue)' },
]
const topAccounts: AccountRow[] = [
  { account: 'Account 1042', requests: 86, avgResponse: '2.4 h' }, { account: 'Account 1107', requests: 74, avgResponse: '3.1 h' },
  { account: 'Account 1219', requests: 69, avgResponse: '2.8 h' }, { account: 'Account 1033', requests: 61, avgResponse: '4.0 h' },
  { account: 'Account 1288', requests: 55, avgResponse: '3.3 h' }, { account: 'Account 1150', requests: 49, avgResponse: '2.9 h' },
]
const avgResponseTimeTrend = [4.1, 4.0, 3.9, 3.9, 3.8, 3.7, 3.6, 3.5, 3.4, 3.3, 3.3, 3.2]

export const BUSINESS_KPIS: BusinessKpiData = {
  tiles: [
    { big: '1,211', viz: { kind: 'sparkline', values: requestTrendValues, color: 'var(--good)' }, icon: 'inbox', label: 'Customer requests this month', status: 'good', statusText: '+8.4%', target: 'vs 1,117 last month' },
    { big: '3.2', unit: 'h', viz: { kind: 'sparkline', values: avgResponseTimeTrend, color: 'var(--good)' }, icon: 'clock', label: 'Average response time', status: 'good', statusText: 'Faster', target: 'Down from 3.8 h' },
    { big: '213', viz: { kind: 'miniBars', values: [97, 75, 28, 13], target: 40, max: 100 }, icon: 'list', label: 'Open requests', status: 'watch', statusText: 'Watch', target: '41 older than 7 days' },
    { big: '71', unit: '%', viz: { kind: 'ring', pct: 71, ringLabel: '71 percent of requests resolved on first contact' }, icon: 'check', label: 'Resolved on first contact', status: 'info', statusText: 'Tracking', target: 'Share of all requests' },
  ],
  topParts,
  requestsByCategory: [
    { label: 'Assemblies', value: 312 }, { label: 'Components', value: 268 }, { label: 'Controls', value: 231 },
    { label: 'Consumables', value: 204 }, { label: 'Accessories', value: 158 }, { label: 'Other', value: 111 },
  ],
  totalRequestsThisMonth: 1211,
  requestTrend: { values: requestTrendValues, labels: trendLabels },
  openByAge,
  byRegion,
  topAccounts,
  footnote: "A live version needs the client's data source and an agreed access model, and the data would stay inside the client's Azure environment, with access controlled through Microsoft tools. The first rollout would cover the technology department only.",
}

export const PROMPT_ANSWERS: PromptAnswer[] = [
  {
    question: 'Top part numbers this month', keywords: ['part', 'pn', 'sku', 'product'],
    title: 'PN-48210 leads with 142 requests', text: 'That is 11.7% of all requests this month. The top five part numbers account for 548 requests.',
    chart: { kind: 'hbars', rows: topParts.slice(0, 5) },
  },
  {
    question: 'Which region sends the most requests?', keywords: ['region', 'where', 'area', 'west', 'east'],
    title: 'The West region leads with 412 requests', text: 'That is 34% of all requests. The Southwest follows with 298.',
    chart: { kind: 'hbars', rows: byRegion },
  },
  {
    question: 'How many open requests are older than a week?', keywords: ['open', 'older', 'age', 'overdue', 'backlog', 'week'],
    title: '41 of 213 open requests are older than 7 days', text: 'That is 19% of the open queue. 13 requests are older than 14 days and may need attention first.',
    chart: { kind: 'hbars', rows: openByAge },
  },
  {
    question: 'Show the request trend for the last 30 days', keywords: ['trend', 'time', 'day', 'volume', 'month'],
    title: 'Weekdays peak near 50 requests, weekends fall below 30', text: 'Volume has risen about 8% on last month, driven by weekday peaks in the last two weeks.',
    chart: { kind: 'line', values: requestTrendValues, labels: trendLabels, color: 'var(--good)' },
  },
  {
    question: 'Which accounts send the most requests?', keywords: ['account', 'customer', 'client'],
    title: 'Account 1042 sends the most requests', text: '86 requests this month, answered in 2.4 hours on average. Account 1033 has the slowest average response at 4.0 hours.',
    chart: { kind: 'hbars', rows: topAccounts.map(a => ({ label: a.account, value: a.requests, color: 'var(--blue)' })) },
  },
]
