import type { IconName } from '../../data/kpiSample'

const PATHS: Record<IconName, JSX.Element> = {
  bolt: <path d="M10 2 4 10h4l-1 6 7-9h-4z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />,
  branch: <g fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="5" cy="4" r="2" /><circle cx="5" cy="14" r="2" /><circle cx="13" cy="7" r="2" /><path d="M5 6v6M13 9c0 3-8 1-8 3" /></g>,
  check: <path d="M3 9.5 7 13.5 15 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" />,
  shield: <path d="M9 2 3 4.5v4.5c0 3.5 2.5 5.7 6 7 3.5-1.3 6-3.5 6-7V4.5z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />,
  chat: <path d="M3 4h12v8H8l-3 3v-3H3z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />,
  clock: <g fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="9" cy="9" r="6.5" /><path d="M9 5v4l3 2" /></g>,
  coin: <g fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="9" cy="9" r="6.5" /><path d="M9 5v8M11 7c0-1-4-1-4 0s4 1 4 2-4 1-4 0" /></g>,
  list: <path d="M4 5h10M4 9h10M4 13h7" stroke="currentColor" strokeWidth="1.8" fill="none" />,
  inbox: <path d="M3 10h4l1 2h2l1-2h4M3 10l2-6h8l2 6v4H3z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />,
}

export function Icon({ name }: { name: IconName }) {
  return <svg className="kd-ico" viewBox="0 0 18 18" aria-hidden="true">{PATHS[name]}</svg>
}
