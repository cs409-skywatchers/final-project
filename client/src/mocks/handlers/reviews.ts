import { http, HttpResponse } from 'msw'
import type { Review, ReviewRequest } from '../../api/contract'
import { API_URL } from '../../api/config'
import * as db from '../db'
import { allReviews, apiError } from '../util'

const stars = (b: ReviewRequest) => [b.accessibility, b.darkness, b.safety].every((n) => Number.isInteger(n) && n >= 1 && n <= 5)
const invalid = () => apiError(422, 'invalid', 'Rate accessibility, darkness and safety from 1 to 5.')
/** The server's rule: "YYYY-MM-DD", a real day, not after tomorrow. */
const badVisit = (v: string | null | undefined) =>
  !!v && (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v)) || Date.parse(`${v}T00:00:00Z`) > Date.now() + 86_400_000)
const visitError = () => apiError(422, 'invalid_field', 'Check the highlighted fields.', { visitedOn: "The date can't be in the future." })

const spotId = (p: unknown) => decodeURIComponent((p as { id: string }).id)

export const reviewHandlers = [
  http.get(`${API_URL}/spots/:id/reviews`, ({ params }) =>
    HttpResponse.json(allReviews(spotId(params)))),

  http.post(`${API_URL}/spots/:id/reviews`, async ({ request, params }) => {
    const m = db.memberFromRequest(request)
    if (!m) return apiError(401, 'unauthorized', 'Log in to write a Review.')
    const all = db.reviews.all()
    if (all.some((r) => r.spotId === spotId(params) && r.author.id === m.id)) return apiError(409, 'already_reviewed', 'You already reviewed this Spot.')
    const body = (await request.json()) as ReviewRequest
    if (!stars(body)) return invalid()
    if (badVisit(body.visitedOn)) return visitError()
    const review: Review = {
      ...body, cameraSettings: body.cameraSettings ?? null, visitedOn: body.visitedOn || null, id: `review-${Date.now()}`, spotId: spotId(params),
      author: { id: m.id, username: m.username }, createdAt: new Date().toISOString(), updatedAt: null,
    }
    db.reviews.save([review, ...all])
    return HttpResponse.json(review, { status: 201 })
  }),

  http.put(`${API_URL}/spots/:id/reviews/mine`, async ({ request, params }) => {
    const m = db.memberFromRequest(request)
    if (!m) return apiError(401, 'unauthorized', 'Log in to edit your Review.')
    const all = db.reviews.all()
    const mine = all.find((r) => r.spotId === spotId(params) && r.author.id === m.id)
    if (!mine) return apiError(404, 'not_found', 'You have not reviewed this Spot.')
    const body = (await request.json()) as ReviewRequest
    if (!stars(body)) return invalid()
    if (badVisit(body.visitedOn)) return visitError()
    const edited: Review = { ...mine, ...body, cameraSettings: body.cameraSettings ?? null, visitedOn: body.visitedOn || null, updatedAt: new Date().toISOString() }
    db.reviews.save(all.map((r) => (r.id === mine.id ? edited : r)))
    return HttpResponse.json(edited)
  }),

  http.delete(`${API_URL}/spots/:id/reviews/mine`, ({ request, params }) => {
    const m = db.memberFromRequest(request)
    if (!m) return apiError(401, 'unauthorized', 'Log in to delete your Review.')
    const all = db.reviews.all()
    const mine = all.find((r) => r.spotId === spotId(params) && r.author.id === m.id)
    if (!mine) return apiError(404, 'not_found', "You haven't reviewed this Spot.")
    db.reviews.save(all.filter((r) => r.id !== mine.id))
    return new HttpResponse(null, { status: 204 })
  }),
]
