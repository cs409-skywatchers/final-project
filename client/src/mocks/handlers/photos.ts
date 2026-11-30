// Groundwork for the Photos job: photos have no files yet, so `url` is null and the client draws a placeholder.
import { http, HttpResponse } from 'msw'
import type { Photo, PhotosResponse } from '../../api/contract'
import { API_URL } from '../../api/config'
import { COMMUNITY } from '../data/community'

export const photoHandlers = [
  http.get(`${API_URL}/spots/:id/photos`, ({ params }) => {
    const id = decodeURIComponent(params.id as string)
    const c = COMMUNITY[id]
    const make = (kind: Photo['kind'], n: number): Photo[] =>
      Array.from({ length: n }, (_, i) => ({
        id: `${id}:${kind}:${i}`, spotId: id, kind, url: null, createdAt: '2026-10-01T00:00:00.000Z',
        cameraSettings: kind === 'night' ? (i === 0 ? (c?.heroCamera ?? null) : (c?.reviews[i % 2]?.[3] ?? null)) : null,
        author: { id: 'author-daniel', username: 'Daniel' },
      }))
    const night = c ? Math.min(9, c.photoCount) : 0
    return HttpResponse.json<PhotosResponse>({ night: make('night', night), daytime: make('daytime', c ? 4 : 0) })
  }),
]
