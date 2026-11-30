import { http, HttpResponse } from 'msw'
import type { Photo, PhotosResponse } from '../../api/contract'
import { API_URL } from '../../api/config'
import { COMMUNITY } from '../data/community'
import * as db from '../db'
import { apiError } from '../util'

const spotId = (p: unknown) => decodeURIComponent((p as { id: string }).id)

export const photoHandlers = [
  http.get(`${API_URL}/spots/:id/photos`, ({ params }) => {
    const id = spotId(params)
    const c = COMMUNITY[id]
    const make = (kind: Photo['kind'], n: number): Photo[] =>
      Array.from({ length: n }, (_, i) => ({
        id: `${id}:${kind}:${i}`, spotId: id, kind, url: null, createdAt: '2026-10-01T00:00:00.000Z',
        cameraSettings: kind === 'night' ? (i === 0 ? (c?.heroCamera ?? null) : (c?.reviews[i % 2]?.[3] ?? null)) : null,
        author: { id: 'author-daniel', username: 'Daniel' },
      }))
    const mine = db.photos.all().filter((p) => p.spotId === id)
    return HttpResponse.json<PhotosResponse>({
      night: [...mine.filter((p) => p.kind === 'night'), ...make('night', c?.photoCount ?? 0)],
      daytime: [...mine.filter((p) => p.kind === 'daytime'), ...make('daytime', c ? 4 : 0)],
    })
  }),

  http.post(`${API_URL}/spots/:id/photos`, async ({ request, params }) => {
    const m = db.memberFromRequest(request)
    if (!m) return apiError(401, 'unauthorized', 'Log in to add photos.')
    const form = await request.formData()
    const file = form.get('file')
    const kind = form.get('kind')
    if (!file || typeof file === 'string' || (kind !== 'night' && kind !== 'daytime')) return apiError(422, 'invalid', 'Send an image and its kind.')
    const photo: Photo = {
      id: `photo-${Date.now()}-${db.photos.all().length}`, spotId: spotId(params), kind,
      cameraSettings: String(form.get('cameraSettings') ?? '') || null,
      author: { id: m.id, username: m.username }, createdAt: new Date().toISOString(),
      url: typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null,
    }
    db.photos.save([photo, ...db.photos.all()])
    return HttpResponse.json(photo, { status: 201 })
  }),
]
