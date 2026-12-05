import { useEffect, useRef, type ReactNode } from 'react'
import { Back, Close, Forward } from './Icons'
import SoftImage from './SoftImage'
import type { Photo } from '../api'

/** One picture of a Spot: an operator photo, a Member's photo, or the aerial view of the pin. */
export interface GalleryPhoto {
  url: string
  /** What the picture shows; also its alt text. */
  caption: string
  /** Who took it or where it is from. */
  credit: string
  tone: 'day' | 'night' | 'aerial'
  /** Camera settings (and lens) of a Member's photo. */
  detail?: string | null
  /** The Member's photo behind this picture, so its poster can edit or delete it. */
  photo?: Photo
}

/**
 * Every photo of a Spot, one at a time, over the page. Arrow keys and the side buttons step through them,
 * the strip at the bottom jumps, and Escape or the close button returns to the page.
 */
export default function Lightbox({ title, photos, index, onIndex, onClose, footer, onBroken, actions }: {
  title: string
  photos: GalleryPhoto[]
  index: number
  onIndex: (i: number) => void
  onClose: () => void
  footer?: ReactNode
  onBroken?: (url: string) => void
  /** Extra controls under the current photo's caption, e.g. Edit and Delete for the viewer's own photo. */
  actions?: (photo: GalleryPhoto) => ReactNode
}) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const stripRef = useRef<HTMLDivElement>(null)
  const n = photos.length
  const step = (d: number) => onIndex((index + d + n) % n)

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = overflow; opener?.focus?.() }
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Typing in a caption field moves the caret, not the photo.
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowRight') step(1)
      else if (e.key === 'ArrowLeft') step(-1)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })
  useEffect(() => {
    stripRef.current?.children[index]?.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: 'smooth' })
  }, [index])

  const photo = photos[index]
  if (!photo) return null
  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label={`Photos of ${title}`}>
      <div className="lb-top">
        <button ref={closeRef} className="lb-btn" aria-label="Close photos" onClick={onClose}><Close size={20} /></button>
        <span className="lb-count" aria-live="polite">{index + 1} / {n}</span>
        <span className="lb-extra">{footer}</span>
      </div>
      <div className="lb-stage" onClick={(e) => e.target === e.currentTarget && onClose()}>
        {n > 1 && <button className="lb-btn lb-prev" aria-label="Previous photo" onClick={() => step(-1)}><Back size={22} /></button>}
        <figure key={photo.url}>
          <SoftImage tone={photo.tone} src={photo.url} alt={photo.caption} onError={() => onBroken?.(photo.url)} />
          <figcaption>
            {photo.caption && <b>{photo.caption}</b>}
            {photo.detail && <code>{photo.detail}</code>}
            <small>{photo.credit}</small>
            {actions?.(photo)}
          </figcaption>
        </figure>
        {n > 1 && <button className="lb-btn lb-next" aria-label="Next photo" onClick={() => step(1)}><Forward size={22} /></button>}
      </div>
      {n > 1 && (
        <div className="lb-strip" ref={stripRef}>
          {photos.map((p, i) => (
            <button key={p.url} aria-label={`Photo ${i + 1}: ${p.caption}`} aria-current={i === index || undefined} onClick={() => onIndex(i)}>
              <SoftImage tone={p.tone} src={p.url} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
