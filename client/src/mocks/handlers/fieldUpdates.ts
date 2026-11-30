// Groundwork for the Field update job.
import { http, HttpResponse } from 'msw'
import type { FieldUpdate, FieldUpdateRequest } from '../../api/contract'
import { API_URL } from '../../api/config'
import * as db from '../db'
import { apiError } from '../util'

const spotId = (p: unknown) => decodeURIComponent((p as { id: string }).id)

export const fieldUpdateHandlers = [
  http.get(`${API_URL}/spots/:id/field-updates`, ({ params }) =>
    HttpResponse.json(db.updates.all().filter((u) => u.spotId === spotId(params)))),

  http.post(`${API_URL}/spots/:id/field-updates`, async ({ request, params }) => {
    const m = db.memberFromRequest(request)
    if (!m) return apiError(401, 'unauthorized', 'Log in to post a Field update.')
    const body = (await request.json()) as FieldUpdateRequest
    const update: FieldUpdate = { ...body, id: `update-${Date.now()}`, spotId: spotId(params), author: { id: m.id, username: m.username }, createdAt: new Date().toISOString() }
    db.updates.save([update, ...db.updates.all()])
    return HttpResponse.json(update, { status: 201 })
  }),
]
