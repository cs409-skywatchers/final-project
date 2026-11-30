import { useState } from 'react'
import type { Photo } from '../api'
import { monthYear } from '../lib/format'
import NightArt from './NightArt'

/** One photo with its camera settings and who took it. A photo with no file, or whose file a reload lost, draws the placeholder sky. */
export default function PhotoTile({ photo }: { photo: Photo }) {
  const [broken, setBroken] = useState(false)
  return (
    <li className="photo">
      <span className="photo-img">
        {photo.url && !broken ? (
          <img src={photo.url} alt="" onError={() => setBroken(true)} />
        ) : photo.kind === 'night' ? (
          <NightArt seed={photo.id} band />
        ) : (
          <span className="night-art" aria-hidden="true" style={{ background: 'linear-gradient(var(--day-sky) 55%, var(--day-field) 55%)' }} />
        )}
      </span>
      {photo.cameraSettings && <code>{photo.cameraSettings}</code>}
      <small>{photo.author.username} · {monthYear(photo.createdAt)}</small>
    </li>
  )
}
