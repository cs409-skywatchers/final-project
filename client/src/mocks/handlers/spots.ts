import { sampleAtlas } from '../../../../skywindow-map/skywindow_data/sample-atlas.mjs'
import { http, HttpResponse } from 'msw'
import type { ListSpotsResponse, NewSpotRequest, SpotDetail } from '../../api/contract'
import { API_URL } from '../../api/config'
import { COMMUNITY } from '../data/community'
import * as db from '../db'
import { apiError, detailBase, loadSpots, miles, summarize } from '../util'

const CHAMPAIGN = { lat: 40.1164, lng: -88.2434 }

const originOf = (url: URL) => ({
  lat: Number(url.searchParams.get('lat') ?? CHAMPAIGN.lat),
  lng: Number(url.searchParams.get('lng') ?? CHAMPAIGN.lng),
})
const num = (url: URL, key: string) => (url.searchParams.has(key) ? Number(url.searchParams.get(key)) : undefined)

export const spotHandlers = [
  http.get(`${API_URL}/spots`, async ({ request }) => {
    const url = new URL(request.url)
    const origin = originOf(url)
    const maxDistance = num(url, 'maxDistanceMi') ?? Infinity
    const maxBortle = num(url, 'maxBortle') ?? Infinity
    const wantParking = url.searchParams.get('overnightParking') === 'yes'
    const wantCell = url.searchParams.get('cellService') === 'yes'
    const savedOnly = url.searchParams.get('saved') === 'true'
    const savedIds = new Set<string>()
    if (savedOnly) {
      const member = db.memberFromRequest(request)
      if (!member) return apiError(401, 'unauthorized', 'Log in to see your Saved spots.')
      db.saved.get(member.id).forEach((id) => savedIds.add(id))
    }

    const hidden = { overnightParking: 0, cellService: 0 }
    const spots = (await loadSpots())
      .filter(s => miles(origin.lat, origin.lng, s.lat, s.lng) <= maxDistance)
      .map((s) => summarize(s, origin))
      .filter((s) => {
        if (s.estimatedBortle > maxBortle || (savedOnly && !savedIds.has(s.id))) return false
        const parkingOk = !wantParking || s.overnightParking === 'yes'
        const cellOk = !wantCell || s.cellService === 'yes'
        if (parkingOk && cellOk) return true
        if (wantParking && s.overnightParking === 'unknown' && cellOk) hidden.overnightParking++
        if (wantCell && s.cellService === 'unknown' && parkingOk) hidden.cellService++
        return false
      })
      .sort((a, b) => a.estimatedBortle - b.estimatedBortle || a.distanceMi - b.distanceMi)
    return HttpResponse.json<ListSpotsResponse>({ spots, hiddenUnknown: hidden })
  }),

  http.get(`${API_URL}/spots/:id`, async ({ params, request }) => {
    const id = decodeURIComponent(params.id as string)
    const spot = (await loadSpots()).find((s) => s.id === id)
    if (!spot) return apiError(404, 'not_found', 'No Spot has that id.')
    const entry = COMMUNITY[id]
    const author = (username: string) => ({ id: `author-${username.toLowerCase()}`, username })
    const detail: SpotDetail = {
      ...detailBase(spot, originOf(new URL(request.url))),
      reviews: [
        ...db.reviews.all().filter((r) => r.spotId === id),
        ...(entry?.reviews ?? []).map(([by, date, text, cameraSettings], i) => ({
          id: `${id}:review:${i}`, spotId: id, author: author(by), text, cameraSettings,
          accessibility: entry.ratings[0], darkness: entry.ratings[1], safety: entry.ratings[2],
          createdAt: new Date(date).toISOString(), updatedAt: null,
        })),
      ].slice(0, 4),
      fieldUpdates: [
        ...db.updates.all().filter((u) => u.spotId === id),
        ...(entry?.updates ?? []).map(([kind, text, hoursAgo, by], i) => ({
          id: `${id}:update:${i}`, spotId: id, kind, text, author: author(by),
          createdAt: new Date(Date.now() - hoursAgo * 3_600_000).toISOString(),
        })),
      ].slice(0, 3),
    }
    return HttpResponse.json(detail)
  }),

  http.delete(`${API_URL}/spots/:id`, ({ params, request }) => {
    const m = db.memberFromRequest(request)
    if (!m) return apiError(401, 'unauthorized', 'Log in to continue.')
    const id = decodeURIComponent(params.id as string)
    const spot = db.added.all().find((s) => s.id === id)
    if (!spot?.createdBy || spot.createdBy !== m.id) return apiError(403, 'forbidden', 'Only the member who added this Spot can delete it.')
    const byOthers = (list: { spotId: string; author: { id: string } }[]) => list.some((x) => x.spotId === id && x.author.id !== m.id)
    if (byOthers(db.reviews.all()) || byOthers(db.updates.all()) || byOthers(db.photos.all())) {
      return apiError(409, 'conflict', "Other members have posted reviews, photos or field updates here, so this Spot can't be deleted.")
    }
    db.removeSpot(id)
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(`${API_URL}/spots`, async ({ request }) => {
    const member = db.memberFromRequest(request)
    if (!member) return apiError(401, 'unauthorized', 'Log in to add a Spot.')
    const body = (await request.json()) as NewSpotRequest
    if (!body.name?.trim()) return apiError(422, 'invalid', 'Name the Spot.', { name: 'Name the Spot.' })
    let nearest
    let distance = 250
    for (const site of await loadSpots()) {
      if (site.kind === 'member_spot') continue
      const candidate = miles(body.lat, body.lng, site.lat, site.lng)
      if (candidate <= distance) { nearest = site; distance = candidate }
    }
    if (!nearest) {
      const message = 'SkyWindow can only place Spots within 250 miles of a known Spot.'
      return apiError(422, 'invalid_field', message, { lat: message, lng: message })
    }
    const pinBortle = await sampleAtlas(body.lat, body.lng)
    const { hazards, viewingDirections, terrain, horizon, parkingNote, gettingThere } = body
    const spot: db.AddedSpot = {
      id: `member:${Date.now()}`, name: body.name.trim(), lat: body.lat, lng: body.lng, state: nearest.state, kind: 'member_spot',
      bortle: pinBortle ?? nearest.bortle, bortleBasis: pinBortle == null ? 'nearby_catalogue' : undefined, parking: body.overnightParking, cell: body.cellService,
      hazards, viewingDirections, terrain, horizon, parkingNote, gettingThere, createdBy: member.id,
    }
    db.added.save([...db.added.all(), spot])
    return HttpResponse.json(summarize(spot, body), { status: 201 })
  }),
]
