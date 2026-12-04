import { useEffect, useState } from 'react'
import type { DevAgentKpiData, BusinessKpiData } from '../data/kpiSample'
import { getDevAgentKpis, getBusinessKpis } from '../api/kpi'
import { DashboardTabs, type DashboardTab } from '../components/kpi/DashboardTabs'
import { DevAgentDashboard } from '../components/kpi/DevAgentDashboard'
import { BusinessDashboard } from '../components/kpi/BusinessDashboard'

const TABS: DashboardTab[] = [{ id: 'dev', label: 'Dev Agent KPIs' }, { id: 'business', label: 'Business data' }]

export function KpiPage() {
  const [activeTab, setActiveTab] = useState('dev')
  const [devData, setDevData] = useState<DevAgentKpiData | null>(null)
  const [businessData, setBusinessData] = useState<BusinessKpiData | null>(null)

  useEffect(() => { void getDevAgentKpis().then(setDevData) }, [])
  useEffect(() => { void getBusinessKpis().then(setBusinessData) }, [])

  return <>
    <div className="banner"><b>POC DEMO</b> &nbsp;</div>
    <header className="nav"><div className="nav-in">
      <a className="brand-lockup" href="/" aria-label="Back to Netsmartz Dev Agent Console">
        <span className="brand-image-wrap"><img className="brand-image" src="/netsmartz-logo.jpg" alt="Netsmartz" /></span>
        <span className="brand-divider" aria-hidden="true" />
        <span className="brand-product">Dev Agent<br /><small>KPI DASHBOARDS</small></span>
      </a>
      <DashboardTabs tabs={TABS} activeId={activeTab} onChange={setActiveTab} />
      <a className="nav-back" href="/">&larr; Back to console</a>
    </div></header>
    <main>
      <section id="panel-dev" role="tabpanel" aria-labelledby="tab-dev" hidden={activeTab !== 'dev'}>
        {devData && <DevAgentDashboard data={devData} />}
      </section>
      <section id="panel-business" role="tabpanel" aria-labelledby="tab-business" hidden={activeTab !== 'business'}>
        {businessData && <BusinessDashboard data={businessData} />}
      </section>
    </main>
    <footer className="light"><div className="wrap">Netsmartz Dev Agent Console. Proof of concept. Sample data. Built for demonstration.</div></footer>
  </>
}
