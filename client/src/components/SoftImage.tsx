import { useState, type ImgHTMLAttributes } from 'react'

/**
 * A photo that does not pop in: a tinted placeholder with a soft shimmer holds its place, and the photo fades in from
 * blurred to sharp once it has loaded. The tint hints at what is coming: daylight ground, an aerial view, or night sky.
 * Give it a `key` of the url where the url can change, so a new photo starts blurred again.
 */
export default function SoftImage({ tone = 'day', className, onLoad, ...img }: ImgHTMLAttributes<HTMLImageElement> & { tone?: 'day' | 'aerial' | 'night' }) {
  const [loaded, setLoaded] = useState(false)
  return (
    <span className={['soft-img', `tone-${tone}`, loaded && 'is-loaded', className].filter(Boolean).join(' ')}>
      <img
        decoding="async"
        {...img}
        // A photo already in the cache can finish before React sees its load event.
        ref={(el) => { if (el?.complete && el.naturalWidth) setLoaded(true) }}
        onLoad={(e) => { setLoaded(true); onLoad?.(e) }}
      />
    </span>
  )
}
