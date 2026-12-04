import { STAGES } from '../data/mock'
import { StageArt, ROLE_LABELS } from './LiveRun'

const MARQUEE_WORDS = ['STORY', 'PLAN', 'CODE', 'TEST', 'REVIEW', 'SHIP']

export function HowItWorks() {
  return <section className="dark pad how-section" id="how"><div className="wrap rail" style={{ borderTop: '1px dashed rgba(255,255,255,.18)', paddingTop: 72 }}>
    <div className="sec-head"><div><div className="tag" data-reveal>[ AGENT WORKFLOW ]</div><h2 data-reveal style={{ marginTop: 12 }}>How the agent gets from story to PR.</h2><p data-reveal>Six stages run end to end on every story. A developer approves the pull request at the end, every time.</p></div></div>
    <div className="how-marquee" aria-hidden="true" data-reveal><div className="how-marquee-track">
      {[...MARQUEE_WORDS, ...MARQUEE_WORDS, ...MARQUEE_WORDS].map((word, index) => <span key={index}>{word}</span>)}
    </div></div>
    <div className="steps">{STAGES.map((stage, i) => <article className="step how-card" data-reveal key={stage.name} style={{ ['--reveal-delay' as string]: `${(i % 3) * 70}ms` }}>
      <div className="frame hatch how-hatch"><div className="art"><StageArt index={i} /></div></div>
      <div className="lab"><span>STEP 0{i + 1}</span><span className="pill">{ROLE_LABELS[stage.agent]}</span></div>
      <h3>{stage.name}</h3><p>{stage.desc}</p>
    </article>)}</div>
  </div></section>
}
