const ITEMS = [
  { n: '01', title: 'GCP-Hosted Deployment', desc: 'Runs inside your own Google Cloud project, with your identity and secrets.' },
  { n: '02', title: 'AWS-Hosted Deployment', desc: 'Runs inside your own AWS account, with your identity and secrets.' },
  { n: '03', title: 'Azure-Hosted Deployment', desc: 'Runs inside your own Azure subscription, with your identity and secrets.' },
  { n: '04', title: 'Open Source', desc: 'Full source available to audit, extend, or self-host under your own license terms.' },
  { n: '05', title: 'Self-Hosted Option', desc: 'Also available fully self-hosted, in your own data center or private cloud.' },
  { n: '06', title: 'SOC 2 Compliance', desc: 'Independent audits, reports available on request.' },
  { n: '07', title: 'Enterprise Ready', desc: 'SSO, audit logs, dedicated support.' },
]

export function SafetyGrid() {
  return <section className="light pad safety-section" id="safety">
    <div className="safety-hatch-strip" aria-hidden="true" />
    <div className="wrap rail">
      <div className="sec-head"><div><div className="tag" data-reveal>[ SECURITY & DEPLOYMENT ]</div><h2 data-reveal style={{ marginTop: 12 }}>Built for teams who review everything.</h2><p data-reveal>A developer approves every pull request. Nothing merges on its own.</p></div>
        <a className="btn ghost sm" data-reveal href="#how">Learn more</a></div>
      <div className="safety-grid">{ITEMS.map((item, index) => <div className="safety-card" data-reveal key={item.n} style={{ ['--reveal-delay' as string]: `${index * 70}ms` }}>
        <span className="safety-index mono">{item.n}</span>
        <h3>{item.title}</h3><p>{item.desc}</p>
      </div>)}</div>
    </div>
  </section>
}
