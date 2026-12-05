import { http, HttpResponse } from 'msw'
import type { Photo, PhotoEditRequest, PhotosResponse } from '../../api/contract'
import { API_URL } from '../../api/config'
import { COMMUNITY } from '../data/community'
import * as db from '../db'
import { apiError } from '../util'

const spotId = (p: unknown) => decodeURIComponent((p as { id: string }).id)
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) || null : null)

/** The caller's own Photo on this Spot, or the error response to send. */
function own(request: Request, params: Record<string, unknown>) {
  const m = db.memberFromRequest(request)
  if (!m) return { error: apiError(401, 'unauthorized', 'Log in to continue.') }
  const all = db.photos.all()
  const mine = all.find((p) => p.id === params.photoId && p.spotId === spotId(params) && p.author.id === m.id)
  return mine ? { all, mine } : { error: apiError(404, 'not_found', 'You have no photo with that id here.') }
}

export const photoHandlers = [
  http.get(`${API_URL}/spots/:id/photos`, ({ params }) => {
    const id = spotId(params)
    const c = COMMUNITY[id]
    const make = (kind: Photo['kind'], n: number): Photo[] =>
      Array.from({ length: n }, (_, i) => ({
        id: `${id}:${kind}:${i}`, spotId: id, kind, url: null, createdAt: '2026-10-01T00:00:00.000Z',
        cameraSettings: kind === 'night' ? (i === 0 ? (c?.heroCamera ?? null) : (c?.reviews[i % 2]?.[3] ?? null)) : null,
        caption: null, lens: null, takenAt: null,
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
      caption: text(form.get('caption'), 280), lens: text(form.get('lens'), 120), takenAt: text(form.get('takenAt'), 40),
      author: { id: m.id, username: m.username }, createdAt: new Date().toISOString(),
      url: typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null,
    }
    db.photos.save([photo, ...db.photos.all()])
    return HttpResponse.json(photo, { status: 201 })
  }),

  http.patch(`${API_URL}/spots/:id/photos/:photoId`, async ({ request, params }) => {
    const found = own(request, params)
    if (found.error) return found.error
    const body = (await request.json()) as PhotoEditRequest
    if (body.kind !== undefined && body.kind !== 'night' && body.kind !== 'daytime') {
      return apiError(422, 'invalid_field', 'Check the highlighted fields.', { kind: 'Choose night or daytime.' })
    }
    const edited: Photo = { ...found.mine }
    if ('caption' in body) edited.caption = text(body.caption, 280)
    if ('lens' in body) edited.lens = text(body.lens, 120)
    if (body.kind) edited.kind = body.kind
    if ('cameraSettings' in body) edited.cameraSettings = text(body.cameraSettings, 200)
    db.photos.save(found.all.map((p) => (p.id === edited.id ? edited : p)))
    return HttpResponse.json(edited)
  }),

  http.delete(`${API_URL}/spots/:id/photos/:photoId`, ({ request, params }) => {
    const found = own(request, params)
    if (found.error) return found.error
    db.photos.save(found.all.filter((p) => p.id !== found.mine.id))
    return new HttpResponse(null, { status: 204 })
  }),
]
