import { http, HttpResponse } from 'msw'
import { API_URL } from '../../api/config'
import * as db from '../db'
import { apiError } from '../util'

const unauthorized = () => apiError(401, 'unauthorized', 'Log in first.')

export const savedHandlers = [
  http.get(`${API_URL}/me/saved`, ({ request }) => {
    const m = db.memberFromRequest(request)
    return m ? HttpResponse.json({ spotIds: db.saved.get(m.id) }) : unauthorized()
  }),
  http.put(`${API_URL}/me/saved/:spotId`, ({ request, params }) => {
    const m = db.memberFromRequest(request)
    if (!m) return unauthorized()
    const id = decodeURIComponent(params.spotId as string)
    db.saved.set(m.id, [...new Set([...db.saved.get(m.id), id])])
    return new HttpResponse(null, { status: 204 })
  }),
  http.delete(`${API_URL}/me/saved/:spotId`, ({ request, params }) => {
    const m = db.memberFromRequest(request)
    if (!m) return unauthorized()
    const id = decodeURIComponent(params.spotId as string)
    db.saved.set(m.id, db.saved.get(m.id).filter((s) => s !== id))
    return new HttpResponse(null, { status: 204 })
  }),
]
