import { http, HttpResponse } from 'msw'
import { API_URL } from '../../api/config'
import type { MyFieldUpdate, MyPhoto, MyReview, MySpot } from '../../api/contract'
import * as db from '../db'
import { apiError, loadSpots } from '../util'

const unauthorized = () => apiError(401, 'unauthorized', 'Log in first.')
const newest = (a: { createdAt: string }, b: { createdAt: string }) => b.createdAt.localeCompare(a.createdAt)

export const profileHandlers = [
    http.get(`${API_URL}/me/spots`, ({ request }) => {
        const m = db.memberFromRequest(request)
        if (!m) return unauthorized()
        // Member-added pins are numbered "member:<timestamp>", which is when they were added.
        const mine: MySpot[] = db.added.all().filter((s) => s.createdBy === m.id).map((s) => ({
            id: s.id, name: s.name, state: s.state,
            createdAt: new Date(Number(s.id.split(':')[1]) || 0).toISOString(),
        }))
        return HttpResponse.json(mine.sort(newest))
    }),
    http.get(`${API_URL}/me/reviews`, async ({ request }) => {
        const m = db.memberFromRequest(request)
        if (!m) return unauthorized()
        const names = new Map((await loadSpots()).map((s) => [s.id, s.name]))
        const mine: MyReview[] = db.reviews.all().filter((r) => r.author.id === m.id)
            .map((r) => ({ ...r, spotName: names.get(r.spotId) ?? 'Unknown spot' }))
        return HttpResponse.json(mine.sort(newest))
    }),
    http.get(`${API_URL}/me/field-updates`, async ({ request }) => {
        const m = db.memberFromRequest(request)
        if (!m) return unauthorized()
        const names = new Map((await loadSpots()).map((s) => [s.id, s.name]))
        const mine: MyFieldUpdate[] = db.updates.all().filter((u) => u.author.id === m.id)
            .map((u) => ({ ...u, spotName: names.get(u.spotId) ?? 'Unknown spot' }))
        return HttpResponse.json(mine.sort(newest))
    }),
    http.get(`${API_URL}/me/photos`, async ({ request }) => {
        const m = db.memberFromRequest(request)
        if (!m) return unauthorized()
        const names = new Map((await loadSpots()).map((s) => [s.id, s.name]))
        const mine: MyPhoto[] = db.photos.all().filter((p) => p.author.id === m.id)
            .map((p) => ({ ...p, spotName: names.get(p.spotId) ?? 'Unknown spot' }))
        return HttpResponse.json(mine.sort(newest))
    }),
]