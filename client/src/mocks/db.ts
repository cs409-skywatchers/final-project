// Mock state (Members, Saved spots, community posts) lives in localStorage so it survives a reload.
import type { FieldUpdate, Member, NewSpotRequest, Photo, Review } from '../api/contract'
import { TOKEN_KEY } from '../api/config'
import { SEED_MEMBER } from './data/seed'
import type { RawSpot } from './util'

const KEYS = { members: 'sw.mock.members', saved: 'sw.mock.saved', reviews: 'sw.mock.reviews', updates: 'sw.mock.updates', photos: 'sw.mock.photos', added: 'sw.mock.added' }

type StoredMember = Member & { password: string }

function read<T>(key: string, fallback: T): T {
  const raw = localStorage.getItem(key)
  return raw ? (JSON.parse(raw) as T) : fallback
}
const write = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value))

export const members = {
  all: () => read<StoredMember[]>(KEYS.members, [SEED_MEMBER]),
  save: (list: StoredMember[]) => write(KEYS.members, list),
}
export const saved = {
  get: (memberId: string) => read<Record<string, string[]>>(KEYS.saved, {})[memberId] ?? [],
  set: (memberId: string, ids: string[]) => write(KEYS.saved, { ...read(KEYS.saved, {}), [memberId]: ids }),
}
export const reviews = { all: () => read<Review[]>(KEYS.reviews, []), save: (l: Review[]) => write(KEYS.reviews, l) }
export const updates = { all: () => read<FieldUpdate[]>(KEYS.updates, []), save: (l: FieldUpdate[]) => write(KEYS.updates, l) }

/** Photos Members uploaded. The image itself is an object URL, which a reload loses; the entry stays. */
export const photos = { all: () => read<Photo[]>(KEYS.photos, []), save: (l: Photo[]) => write(KEYS.photos, l) }

/** Spots Members added, with the ground details the trimmed Spot data has no room for. */
export type AddedSpot = RawSpot & Pick<NewSpotRequest, 'gettingThere' | 'terrain' | 'horizon' | 'parkingNote' | 'accessHours' | 'hazards' | 'viewingDirections' | 'description' | 'parkingCapacity'>
  & { /** The Member who added it; null once they delete their account. Older demo pins have none. */ createdBy?: string | null }
export const added = { all: () => read<AddedSpot[]>(KEYS.added, []), save: (l: AddedSpot[]) => write(KEYS.added, l) }

/** Who added a Spot, as SpotDetail.addedBy. */
export function addedBy(spotId: string) {
  const creator = added.all().find((s) => s.id === spotId)?.createdBy
  const m = creator ? members.all().find((x) => x.id === creator) : undefined
  return m ? { id: m.id, username: m.username } : null
}

/** Deletes one Spot a Member added, with everything posted there. */
export function removeSpot(spotId: string) {
  added.save(added.all().filter((s) => s.id !== spotId))
  reviews.save(reviews.all().filter((r) => r.spotId !== spotId))
  updates.save(updates.all().filter((u) => u.spotId !== spotId))
  photos.save(photos.all().filter((p) => p.spotId !== spotId))
  const lists = read<Record<string, string[]>>(KEYS.saved, {})
  write(KEYS.saved, Object.fromEntries(Object.entries(lists).map(([m, ids]) => [m, ids.filter((id) => id !== spotId)])))
}

/** Deletes a Member with their Reviews, Field updates, Photos and Saved spots. Spots they added stay. */
export function removeMember(memberId: string) {
  members.save(members.all().filter((m) => m.id !== memberId))
  reviews.save(reviews.all().filter((r) => r.author.id !== memberId))
  updates.save(updates.all().filter((u) => u.author.id !== memberId))
  photos.save(photos.all().filter((p) => p.author.id !== memberId))
  const lists = read<Record<string, string[]>>(KEYS.saved, {})
  delete lists[memberId]
  write(KEYS.saved, lists)
  added.save(added.all().map((s) => (s.createdBy === memberId ? { ...s, createdBy: null } : s)))
}

/** "Reset demo data": forgets every Member, session, Saved spot and post the mock has stored. */
export function resetDemoData() {
  for (const key of [...Object.values(KEYS), TOKEN_KEY]) localStorage.removeItem(key)
}

// A fake JWT: the mock only reads the member id back out of it.
const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '')
export const signToken = (memberId: string) => `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: memberId })}.mock`
export function memberFromRequest(request: Request): StoredMember | null {
  const token = request.headers.get('Authorization')?.replace(/^Bearer /, '')
  if (!token) return null
  try {
    const { sub } = JSON.parse(atob(token.split('.')[1]))
    return members.all().find((m) => m.id === sub) ?? null
  } catch {
    return null
  }
}
