import { request } from './client'
import type {
  AuthResponse, ChangePasswordRequest, DeleteAccountRequest, EditAccountRequest, EditSpotRequest, FieldUpdate, FieldUpdateRequest, ListSpotsQuery, ListSpotsResponse, LoginRequest, Member,
  NewSpotRequest, Photo, PhotoEditRequest, PhotosResponse, SearchSpotsResponse, Review, ReviewRequest, SavedResponse, SignupRequest, SpotDetail, SpotSummary, MyFieldUpdate, MyPhoto, MyReview, MySpot
} from './contract'

export { ApiError, getToken, setToken } from './client'
export type * from './contract'

const sp = (id: string) => `/spots/${encodeURIComponent(id)}`

export const listSpots = (query: ListSpotsQuery, signal?: AbortSignal) =>
  request<ListSpotsResponse>('/spots', { query, signal })
export const getSpot = (id: string, origin: { lat: number; lng: number }, signal?: AbortSignal) =>
  request<SpotDetail>(sp(id), { query: origin, signal })
export const searchSpots = (q: string, origin: { lat: number; lng: number }, signal?: AbortSignal) =>
  request<SearchSpotsResponse>('/spots/search', { query: { q, ...origin }, signal })
export const signup = (body: SignupRequest) => request<AuthResponse>('/auth/signup', { method: 'POST', body })
export const login = (body: LoginRequest) => request<AuthResponse>('/auth/login', { method: 'POST', body })
export const getMe = () => request<Member>('/me')
export const deleteAccount = (body: DeleteAccountRequest) => request<void>('/me', { method: 'DELETE', body })
export const editAccount = (body: EditAccountRequest) => request<Member>('/me', { method: 'PATCH', body })
export const changePassword = (body: ChangePasswordRequest) => request<void>('/me/password', { method: 'PUT', body })
export const listSaved = () => request<SavedResponse>('/me/saved')
export const saveSpot = (id: string) => request<void>(`/me/saved/${encodeURIComponent(id)}`, { method: 'PUT' })
export const unsaveSpot = (id: string) => request<void>(`/me/saved/${encodeURIComponent(id)}`, { method: 'DELETE' })

export const listMySpots = () => request<MySpot[]>('/me/spots')
export const listMyReviews = () => request<MyReview[]>('/me/reviews')
export const listMyFieldUpdates = () => request<MyFieldUpdate[]>('/me/field-updates')
export const listMyPhotos = () => request<MyPhoto[]>('/me/photos')
export const listReviews = (id: string) => request<Review[]>(`${sp(id)}/reviews`)
export const createReview = (id: string, body: ReviewRequest) => request<Review>(`${sp(id)}/reviews`, { method: 'POST', body })
export const editReview = (id: string, body: ReviewRequest) => request<Review>(`${sp(id)}/reviews/mine`, { method: 'PUT', body })
export const deleteReview = (id: string) => request<void>(`${sp(id)}/reviews/mine`, { method: 'DELETE' })
export const listFieldUpdates = (id: string) => request<FieldUpdate[]>(`${sp(id)}/field-updates`)
export const createFieldUpdate = (id: string, body: FieldUpdateRequest) =>
  request<FieldUpdate>(`${sp(id)}/field-updates`, { method: 'POST', body })
export const editFieldUpdate = (id: string, updateId: string, body: FieldUpdateRequest) =>
  request<FieldUpdate>(`${sp(id)}/field-updates/${encodeURIComponent(updateId)}`, { method: 'PATCH', body })
export const deleteFieldUpdate = (id: string, updateId: string) =>
  request<void>(`${sp(id)}/field-updates/${encodeURIComponent(updateId)}`, { method: 'DELETE' })
export const listPhotos = (id: string, signal?: AbortSignal) => request<PhotosResponse>(`${sp(id)}/photos`, { signal })
export const uploadPhoto = (id: string, p: {
  file: File; kind: Photo['kind']; cameraSettings: string; caption?: string; lens?: string; takenAt?: string | null
}) => {
  const body = new FormData()
  body.set('file', p.file)
  body.set('kind', p.kind)
  body.set('cameraSettings', p.cameraSettings)
  if (p.caption) body.set('caption', p.caption)
  if (p.lens) body.set('lens', p.lens)
  if (p.takenAt) body.set('takenAt', p.takenAt)
  return request<Photo>(`${sp(id)}/photos`, { method: 'POST', body })
}
export const editPhoto = (id: string, photoId: string, body: PhotoEditRequest) =>
  request<Photo>(`${sp(id)}/photos/${encodeURIComponent(photoId)}`, { method: 'PATCH', body })
export const deletePhoto = (id: string, photoId: string) =>
  request<void>(`${sp(id)}/photos/${encodeURIComponent(photoId)}`, { method: 'DELETE' })
export const createSpot = (body: NewSpotRequest) => request<SpotSummary>('/spots', { method: 'POST', body })
export const editSpot = (id: string, body: EditSpotRequest) => request<void>(sp(id), { method: 'PATCH', body })
export const deleteSpot = (id: string) => request<void>(sp(id), { method: 'DELETE' })
