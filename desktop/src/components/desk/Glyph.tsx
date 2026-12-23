import type { ReactNode } from "react"

// The window's own line icons, drawn on a 16 grid at one weight.
const GLYPHS = {
  search: <><circle cx="7" cy="7" r="4.5" /><path d="m13.5 13.5-3-3" /></>,
  home: <><path d="M2.5 7 8 2.5 13.5 7v6a.8.8 0 0 1-.8.8H3.3a.8.8 0 0 1-.8-.8Z" /><path d="M6.3 13.5V9.8h3.4v3.7" /></>,
  calls: <path d="M2.5 3.5h11v7.6H7.2L4.4 13.6v-2.5H2.5Z" />,
  people: <><circle cx="8" cy="5.5" r="2.6" /><path d="M3 13.5c.5-2.6 2.5-4 5-4s4.5 1.4 5 4" /></>,
  spark: <path d="M8 2.5c.6 3.4 2.1 4.9 5.5 5.5-3.4.6-4.9 2.1-5.5 5.5C7.4 10.1 5.9 8.6 2.5 8 5.9 7.4 7.4 5.9 8 2.5Z" />,
  gear: <><path d="M2.5 5h6M12 5h1.5M2.5 11H4M7.5 11h6" /><circle cx="10.2" cy="5" r="1.7" /><circle cx="5.7" cy="11" r="1.7" /></>,
  flag: <path d="M4 13.5v-11h7.5l-1.8 3 1.8 3H4" />,
  left: <path d="M10 3.5 5.5 8l4.5 4.5" />,
  right: <path d="M6 3.5 10.5 8 6 12.5" />,
  down: <path d="m4 6 4 4 4-4" />,
  plus: <path d="M8 3v10M3 8h10" />,
  close: <path d="m4 4 8 8M12 4l-8 8" />,
  pane: <><rect x="2" y="3" width="12" height="10" rx="2" /><path d="M10 3v10" /></>,
  side: <><rect x="2" y="3" width="12" height="10" rx="2" /><path d="M6 3v10" /></>,
  talk: <path d="M4 6.2h8M4 9.2h5" />,
  wallet: <><rect x="2" y="4" width="12" height="9" rx="2" /><path d="M10.5 8.5h1M2 6.7h12" /></>,
  all: <path d="M3 4.5h10M3 8h10M3 11.5h10" />,
  chart: <path d="m2.5 11 3.5-4 2.5 2.5 5-6" />,
} satisfies Record<string, ReactNode>

export type GlyphName = keyof typeof GLYPHS

export function Glyph({ name, size = 16 }: { name: GlyphName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none", display: "block" }}>
      {GLYPHS[name]}
    </svg>
  )
}
