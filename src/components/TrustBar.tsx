const PRODUCTS: string[] = []

export function TrustBar() {
  return <section className="light trust-bar"><div className="wrap">
    <div className="trust-caption mono" data-reveal>FROM THE NETSMARTZ FAMILY OF PRODUCTS</div>
    <div className="trust-logos">{PRODUCTS.map((name, index) => <span className="trust-logo" data-reveal key={name} style={{ ['--reveal-delay' as string]: `${index * 60}ms` }}>{name}</span>)}</div>
  </div></section>
}
