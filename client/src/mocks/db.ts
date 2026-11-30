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
export type AddedSpot = RawSpot & Pick<NewSpotRequest, 'gettingThere' | 'terrain' | 'horizon' | 'parkingNote' | 'hazards' | 'viewingDirections'>
export const added = { all: () => read<AddedSpot[]>(KEYS.added, []), save: (l: AddedSpot[]) => write(KEYS.added, l) }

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
