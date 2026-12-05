import type { ReactNode, SVGProps } from 'react'

function Icon({ size = 20, children, ...rest }: { size?: number; children: ReactNode } & SVGProps<SVGSVGElement>) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="icon" {...rest}>
      {children}
    </svg>
  )
}
type P = { size?: number }

export const Spark = ({ size = 24 }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="spark">
    <path d="M12 2.5 L13.8 10.2 L21.5 12 L13.8 13.8 L12 21.5 L10.2 13.8 L2.5 12 L10.2 10.2 Z" />
  </svg>
)
export const Search = (p: P) => <Icon {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Icon>
export const Locate = (p: P) => <Icon {...p}><circle cx="12" cy="12" r="3" /><circle cx="12" cy="12" r="7" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></Icon>
export const Moon = (p: P) => <Icon {...p}><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" /></Icon>
export const Sun = (p: P) => <Icon {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></Icon>
export const Menu = (p: P) => <Icon {...p}><path d="M4 7h16M4 12h16M4 17h16" /></Icon>
export const User = (p: P) => <Icon {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.5-6 8-6s8 2 8 6" /></Icon>
export const Close = (p: P) => <Icon {...p}><path d="m6 6 12 12M18 6 6 18" /></Icon>
export const Back = (p: P) => <Icon {...p}><path d="m15 5-7 7 7 7" /></Icon>
export const Forward = (p: P) => <Icon {...p}><path d="m9 5 7 7-7 7" /></Icon>
export const Grid = (p: P) => <Icon {...p}><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" /></Icon>
export const Share = (p: P) => <Icon {...p}><path d="M12 15V3M8 7l4-4 4 4M5 12v8h14v-8" /></Icon>
export const Layers = (p: P) => <Icon {...p}><path d="m12 3 9 5-9 5-9-5 9-5ZM3 13l9 5 9-5" /></Icon>
export const Signal = (p: P) => <Icon {...p}><path d="M4 20v-3M9 20v-7M14 20V9M19 20V4" /></Icon>
export const MapIcon = (p: P) => <Icon {...p}><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2ZM9 4v14M15 6v14" /></Icon>
export const List = (p: P) => <Icon {...p}><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></Icon>
export const Plus = (p: P) => <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></Icon>
/** The map's zoom glyphs, drawn so they sit in the centre of a round button (a text "+" sits on the font's baseline). */
export const ZoomIn = (p: P) => <Icon {...p}><path d="M12 5v14M5 12h14" /></Icon>
export const ZoomOut = (p: P) => <Icon {...p}><path d="M5 12h14" /></Icon>
export const Heart = ({ filled, size = 24 }: P & { filled?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={filled ? 'icon heart is-filled' : 'icon heart'}>
    <path d="M12 20.5s-8-4.9-8-11A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5c0 6.1-8 11-8 11Z" />
  </svg>
)
export const Star = ({ size = 14 }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="star-icon">
    <path d="m12 2.5 2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.2 6.1 20.6l1.3-6.6L2.5 9.4l6.6-.8Z" />
  </svg>
)
export const Upload = (p: P) => <Icon {...p}><path d="M12 16V4M7 9l5-5 5 5M4 16v4h16v-4" /></Icon>
export const Check = (p: P) => <Icon {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></Icon>
export const Sliders = (p: P) => <Icon {...p}><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></Icon>
export const Expand = (p: P) => <Icon {...p}><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" /></Icon>
