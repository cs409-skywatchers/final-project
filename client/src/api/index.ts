import { request } from './client'
import type {
  AuthResponse, DeleteAccountRequest, FieldUpdate, FieldUpdateRequest, ListSpotsQuery, ListSpotsResponse, LoginRequest, Member,
  NewSpotRequest, Photo, PhotosResponse, Review, ReviewRequest, SavedResponse, SignupRequest, SpotDetail, SpotSummary,
} from './contract'

export { ApiError, getToken, setToken } from './client'
export type * from './contract'

const sp = (id: string) => `/spots/${encodeURIComponent(id)}`

export const listSpots = (query: ListSpotsQuery, signal?: AbortSignal) =>
  request<ListSpotsResponse>('/spots', { query, signal })
export const getSpot = (id: string, origin: { lat: number; lng: number }, signal?: AbortSignal) =>
  request<SpotDetail>(sp(id), { query: origin, signal })
export const signup = (body: SignupRequest) => request<AuthResponse>('/auth/signup', { method: 'POST', body })
export const login = (body: LoginRequest) => request<AuthResponse>('/auth/login', { method: 'POST', body })
export const getMe = () => request<Member>('/me')
export const deleteAccount = (body: DeleteAccountRequest) => request<void>('/me', { method: 'DELETE', body })
export const listSaved = () => request<SavedResponse>('/me/saved')
export const saveSpot = (id: string) => request<void>(`/me/saved/${encodeURIComponent(id)}`, { method: 'PUT' })
export const unsaveSpot = (id: string) => request<void>(`/me/saved/${encodeURIComponent(id)}`, { method: 'DELETE' })

export const listReviews = (id: string) => request<Review[]>(`${sp(id)}/reviews`)
export const createReview = (id: string, body: ReviewRequest) => request<Review>(`${sp(id)}/reviews`, { method: 'POST', body })
export const editReview = (id: string, body: ReviewRequest) => request<Review>(`${sp(id)}/reviews/mine`, { method: 'PUT', body })
export const deleteReview = (id: string) => request<void>(`${sp(id)}/reviews/mine`, { method: 'DELETE' })
export const listFieldUpdates = (id: string) => request<FieldUpdate[]>(`${sp(id)}/field-updates`)
export const createFieldUpdate = (id: string, body: FieldUpdateRequest) =>
  request<FieldUpdate>(`${sp(id)}/field-updates`, { method: 'POST', body })
export const listPhotos = (id: string, signal?: AbortSignal) => request<PhotosResponse>(`${sp(id)}/photos`, { signal })
export const uploadPhoto = (id: string, p: { file: File; kind: Photo['kind']; cameraSettings: string }) => {
  const body = new FormData()
  body.set('file', p.file)
  body.set('kind', p.kind)
  body.set('cameraSettings', p.cameraSettings)
  return request<Photo>(`${sp(id)}/photos`, { method: 'POST', body })
}
export const createSpot = (body: NewSpotRequest) => request<SpotSummary>('/spots', { method: 'POST', body })
export const deleteSpot = (id: string) => request<void>(sp(id), { method: 'DELETE' })
