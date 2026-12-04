import { useEffect } from 'react'

export function useReveal(deps: unknown[] = []) {
  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'))
    if (!('IntersectionObserver' in window)) { nodes.forEach(node => node.classList.add('is-visible')); return }
    document.documentElement.classList.add('motion-ready')
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('is-visible'); observer.unobserve(entry.target) }
    }), { threshold: 0.12, rootMargin: '0px 0px -24px 0px' })
    nodes.forEach(node => observer.observe(node))
    return () => { observer.disconnect(); document.documentElement.classList.remove('motion-ready') }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
