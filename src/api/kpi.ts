import { DEV_AGENT_KPIS, BUSINESS_KPIS, type DevAgentKpiData, type BusinessKpiData } from '../data/kpiSample'

// No backend route exists for these yet (unlike /stories and /runs in backend/server.ts),
// so these resolve to the sample data directly. Swap the body for a fetch() call once a
// real endpoint exists, matching the pattern in src/api/client.ts.
export async function getDevAgentKpis(): Promise<DevAgentKpiData> {
  return DEV_AGENT_KPIS
}

export async function getBusinessKpis(): Promise<BusinessKpiData> {
  return BUSINESS_KPIS
}
