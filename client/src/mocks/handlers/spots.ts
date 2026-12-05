import { sampleAtlas } from '../../../../skywindow-map/skywindow_data/sample-atlas.mjs'
import { http, HttpResponse } from 'msw'
import type { EditSpotRequest, ListSpotsResponse, NewSpotRequest, SearchSpotsResponse, SpotDetail } from '../../api/contract'
import { API_URL } from '../../api/config'
import * as db from '../db'
import { allReviews, allUpdates, apiError, detailBase, loadSpots, miles, summarize } from '../util'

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
    const kinds = url.searchParams.get('kind')?.split(',')
    const freeOnly = url.searchParams.get('free') === 'true'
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
        if ((kinds && !kinds.includes(s.kind)) || (freeOnly && s.free !== true)) return false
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

  // Before /spots/:id, which would otherwise read "search" as an id. Same rules as find_spots (migration 008).
  http.get(`${API_URL}/spots/search`, async ({ request }) => {
    const url = new URL(request.url)
    const phrase = (url.searchParams.get('q') ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
    if (phrase.length < 2 || phrase.length > 80) return apiError(400, 'bad_request', 'Search for 2 to 80 characters.', { q: 'Use 2 to 80 characters.' })
    const words = [...new Set(phrase.split(' '))]
    const origin = originOf(url)
    const rank = (name: string) => (name.startsWith(phrase) ? 0 : name.includes(phrase) ? 1 : 2)
    const spots = (await loadSpots())
      .filter((s) => words.every((w) => s.name.toLowerCase().includes(w) || (s.evidence?.recreationArea ?? '').toLowerCase().includes(w)))
      .map((s) => ({ s, miles: miles(origin.lat, origin.lng, s.lat, s.lng) }))
      .sort((a, b) => rank(a.s.name.toLowerCase()) - rank(b.s.name.toLowerCase()) || a.miles - b.miles)
      .slice(0, 8)
      .map(({ s, miles: d }) => ({ id: s.id, name: s.name, state: s.state, kind: s.kind, lat: s.lat, lng: s.lng, distanceMi: Math.round(d), area: s.evidence?.recreationArea ?? null }))
    return HttpResponse.json<SearchSpotsResponse>({ spots })
  }),

  http.get(`${API_URL}/spots/:id`, async ({ params, request }) => {
    const id = decodeURIComponent(params.id as string)
    const spot = (await loadSpots()).find((s) => s.id === id)
    if (!spot) return apiError(404, 'not_found', 'No Spot has that id.')
    const detail: SpotDetail = {
      ...detailBase(spot, originOf(new URL(request.url))),
      reviews: allReviews(id).slice(0, 4),
      fieldUpdates: allUpdates(id).slice(0, 3),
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

  http.patch(`${API_URL}/spots/:id`, async ({ params, request }) => {
    const m = db.memberFromRequest(request)
    if (!m) return apiError(401, 'unauthorized', 'Log in to continue.')
    const id = decodeURIComponent(params.id as string)
    const all = db.added.all()
    const spot = all.find((s) => s.id === id)
    if (!spot?.createdBy || spot.createdBy !== m.id) return apiError(403, 'forbidden', 'Only the member who added this Spot can edit it.')
    const body = (await request.json()) as EditSpotRequest
    if ('name' in body && !body.name?.trim()) return apiError(422, 'invalid_field', 'Check the highlighted fields.', { name: 'Name the Spot.' })
    const text = (v: string | null | undefined, max: number) => v?.trim().slice(0, max) || null
    const next: db.AddedSpot = { ...spot }
    if ('name' in body) next.name = body.name!.trim()
    if (body.overnightParking) next.parking = body.overnightParking
    if (body.cellService) next.cell = body.cellService
    for (const [k, max] of [['terrain', 500], ['horizon', 500], ['parkingNote', 500], ['accessHours', 120], ['gettingThere', 2000], ['description', 2000]] as const) {
      if (k in body) next[k] = text(body[k], max)
    }
    if ('parkingCapacity' in body) next.parkingCapacity = body.parkingCapacity ?? null
    if ('hazards' in body) next.hazards = body.hazards ? [...new Set(body.hazards)] : null
    if ('viewingDirections' in body) next.viewingDirections = body.viewingDirections ? [...new Set(body.viewingDirections)] : null
    db.added.save(all.map((s) => (s.id === id ? next : s)))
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
    const accessHours = body.accessHours?.trim().slice(0, 120) || null
    const description = body.description?.trim().slice(0, 2000) || null
    const parkingCapacity = body.parkingCapacity ?? null
    const spot: db.AddedSpot = {
      id: `member:${Date.now()}`, name: body.name.trim(), lat: body.lat, lng: body.lng, state: nearest.state, kind: 'member_spot',
      bortle: pinBortle ?? nearest.bortle, bortleBasis: pinBortle == null ? 'nearby_catalogue' : undefined, parking: body.overnightParking, cell: body.cellService,
      hazards, viewingDirections, terrain, horizon, parkingNote, accessHours, gettingThere, description, parkingCapacity, createdBy: member.id,
    }
    db.added.save([...db.added.all(), spot])
    return HttpResponse.json(summarize(spot, body), { status: 201 })
  }),
]
