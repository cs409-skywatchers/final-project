import { useRef, useState, type PointerEvent, type ReactNode } from 'react'

export type Snap = 'peek' | 'half' | 'full'
const NEXT: Record<Snap, Snap> = { peek: 'half', half: 'full', full: 'peek' }
const PEEK = 92 // the handle and the title
const TOP_GAP = 76 // full leaves the floating search pill showing

/** A phone's list sheet over the map: drag its handle to peek (title only), half or full; a tap on the handle steps to the next. */
export default function BottomSheet({ snap, onSnap, title, children }: { snap: Snap; onSnap: (s: Snap) => void; title: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null)
  const [live, setLive] = useState<number | null>(null)
  const grab = useRef<{ y: number; h: number; last: number; moved: boolean } | null>(null)
  const dragged = useRef(false)

  const stops = () => {
    const room = ref.current!.parentElement!.clientHeight
    return { peek: PEEK, half: room / 2, full: room - TOP_GAP }
  }
  const down = (e: PointerEvent) => {
    e.currentTarget.setPointerCapture?.(e.pointerId)
    const h = ref.current!.offsetHeight
    grab.current = { y: e.clientY, h, last: h, moved: false }
  }
  const move = (e: PointerEvent) => {
    const g = grab.current
    if (!g) return
    const dy = g.y - e.clientY
    if (Math.abs(dy) > 4) g.moved = true
    if (!g.moved) return
    g.last = Math.min(Math.max(g.h + dy, PEEK), stops().full)
    setLive(g.last)
  }
  const up = () => {
    const g = grab.current
    grab.current = null
    dragged.current = !!g?.moved
    if (!g?.moved) return
    const s = stops()
    const near = (Object.keys(s) as Snap[]).reduce((a, b) => (Math.abs(s[a] - g.last) <= Math.abs(s[b] - g.last) ? a : b))
    setLive(null)
    onSnap(near)
  }
  const tap = () => {
    if (dragged.current) { dragged.current = false; return }
    onSnap(NEXT[snap])
  }

  return (
    <section ref={ref} className={`sheet-list${live === null ? '' : ' is-dragging'}`} data-snap={snap} style={live === null ? undefined : { height: live }} aria-label="Spots">
      <div className="sheet-head" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={tap}>
        <button className="grabber" aria-label="Resize list" />
        <div className="sheet-title">{title}</div>
      </div>
      <div className="sheet-body">{children}</div>
    </section>
  )
}
