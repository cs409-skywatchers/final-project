import { http, HttpResponse } from 'msw'
import type { FieldUpdate, FieldUpdateRequest } from '../../api/contract'
import { API_URL } from '../../api/config'
import { UPDATE_KIND_LABEL } from '../../lib/format'
import * as db from '../db'
import { allUpdates, apiError } from '../util'

const spotId = (p: unknown) => decodeURIComponent((p as { id: string }).id)
const valid = (body: FieldUpdateRequest) => !!body.text?.trim() && body.text.trim().length <= 280 && body.kind in UPDATE_KIND_LABEL
const invalid = () => apiError(422, 'invalid', 'Pick a kind and write up to 280 characters.', { text: 'Write 1 to 280 characters.' })

/** The caller's own Field update on this Spot, or the error response to send. */
function own(request: Request, params: Record<string, unknown>) {
  const m = db.memberFromRequest(request)
  if (!m) return { error: apiError(401, 'unauthorized', 'Log in to continue.') }
  const all = db.updates.all()
  const mine = all.find((u) => u.id === params.updateId && u.spotId === spotId(params) && u.author.id === m.id)
  return mine ? { all, mine } : { error: apiError(404, 'not_found', 'You have no field update with that id here.') }
}

export const fieldUpdateHandlers = [
  http.get(`${API_URL}/spots/:id/field-updates`, ({ params }) =>
    HttpResponse.json(allUpdates(spotId(params)))),

  http.post(`${API_URL}/spots/:id/field-updates`, async ({ request, params }) => {
    const m = db.memberFromRequest(request)
    if (!m) return apiError(401, 'unauthorized', 'Log in to post a Field update.')
    const body = (await request.json()) as FieldUpdateRequest
    if (!valid(body)) return invalid()
    const update: FieldUpdate = {
      kind: body.kind, text: body.text.trim(), id: `update-${Date.now()}`, spotId: spotId(params),
      author: { id: m.id, username: m.username }, createdAt: new Date().toISOString(), updatedAt: null,
    }
    db.updates.save([update, ...db.updates.all()])
    return HttpResponse.json(update, { status: 201 })
  }),

  http.patch(`${API_URL}/spots/:id/field-updates/:updateId`, async ({ request, params }) => {
    const found = own(request, params)
    if (found.error) return found.error
    const body = (await request.json()) as FieldUpdateRequest
    if (!valid(body)) return invalid()
    const edited: FieldUpdate = { ...found.mine, kind: body.kind, text: body.text.trim(), updatedAt: new Date().toISOString() }
    db.updates.save(found.all.map((u) => (u.id === edited.id ? edited : u)))
    return HttpResponse.json(edited)
  }),

  http.delete(`${API_URL}/spots/:id/field-updates/:updateId`, ({ request, params }) => {
    const found = own(request, params)
    if (found.error) return found.error
    db.updates.save(found.all.filter((u) => u.id !== found.mine.id))
    return new HttpResponse(null, { status: 204 })
  }),
]
