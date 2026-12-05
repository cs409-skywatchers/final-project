import { http, HttpResponse } from 'msw'
import type { AuthResponse, ChangePasswordRequest, DeleteAccountRequest, EditAccountRequest, LoginRequest, SignupRequest } from '../../api/contract'
import { API_URL } from '../../api/config'
import * as db from '../db'
import { apiError } from '../util'

const auth = (m: { id: string; username: string; email: string }): AuthResponse => ({
  token: db.signToken(m.id),
  member: { id: m.id, username: m.username, email: m.email },
})

export const authHandlers = [
  http.post(`${API_URL}/auth/signup`, async ({ request }) => {
    const { username, email, password } = (await request.json()) as SignupRequest
    const all = db.members.all()
    const fields: Record<string, string> = {}
    if (all.some((m) => m.email.toLowerCase() === email.trim().toLowerCase())) fields.email = 'An account with this email already exists.'
    if (all.some((m) => m.username.toLowerCase() === username.trim().toLowerCase())) fields.username = 'That username is taken.'
    if (Object.keys(fields).length) return apiError(409, 'taken', 'Email or username is taken.', fields)
    if (password.length < 8) return apiError(422, 'weak_password', 'Password is too short.', { password: 'Use at least 8 characters.' })
    const member = { id: `member-${Date.now()}`, username: username.trim(), email: email.trim(), password }
    db.members.save([...all, member])
    return HttpResponse.json(auth(member), { status: 201 })
  }),

  // Mock login accepts any email and password; an unknown email becomes a new Member.
  http.post(`${API_URL}/auth/login`, async ({ request }) => {
    const { email } = (await request.json()) as LoginRequest
    const all = db.members.all()
    let member = all.find((m) => m.email.toLowerCase() === email.trim().toLowerCase())
    if (!member) {
      member = { id: `member-${Date.now()}`, username: email.split('@')[0] || 'member', email: email.trim(), password: '' }
      db.members.save([...all, member])
    }
    return HttpResponse.json(auth(member))
  }),

  http.get(`${API_URL}/me`, ({ request }) => {
    const m = db.memberFromRequest(request)
    return m ? HttpResponse.json({ id: m.id, username: m.username, email: m.email }) : apiError(401, 'unauthorized', 'Log in first.')
  }),

  http.patch(`${API_URL}/me`, async ({ request }) => {
    const m = db.memberFromRequest(request)
    if (!m) return apiError(401, 'unauthorized', 'Log in to continue.')
    const username = String(((await request.json()) as EditAccountRequest).username ?? '').trim()
    if (username.length < 3 || username.length > 30) return apiError(422, 'invalid_field', 'Check the highlighted fields.', { username: 'Use 3 to 30 characters.' })
    const all = db.members.all()
    if (all.some((x) => x.id !== m.id && x.username.toLowerCase() === username.toLowerCase())) {
      return apiError(409, 'conflict', 'That username is taken.', { username: 'That username is taken.' })
    }
    db.members.save(all.map((x) => (x.id === m.id ? { ...x, username } : x)))
    // The server joins the author's name on every read, so past posts show the new name; the mock stores a copy, so rename it.
    const rename = <T extends { author: { id: string | null; username: string } }>(l: T[]) => l.map((p) => (p.author.id === m.id ? { ...p, author: { ...p.author, username } } : p))
    db.reviews.save(rename(db.reviews.all())); db.updates.save(rename(db.updates.all())); db.photos.save(rename(db.photos.all()))
    return HttpResponse.json({ id: m.id, username, email: m.email })
  }),

  // As with deleting, a Member the mock login made on the fly has no password, so any current password works for them.
  http.put(`${API_URL}/me/password`, async ({ request }) => {
    const m = db.memberFromRequest(request)
    if (!m) return apiError(401, 'unauthorized', 'Log in to continue.')
    const { currentPassword = '', newPassword = '' } = (await request.json()) as Partial<ChangePasswordRequest>
    const bad = (fields: Record<string, string>) => apiError(422, 'invalid_field', 'Check the highlighted fields.', fields)
    if (!currentPassword) return bad({ currentPassword: 'Enter your current password.' })
    if (newPassword.length < 8) return bad({ newPassword: 'Use at least 8 characters.' })
    if (newPassword === currentPassword) return bad({ newPassword: 'Pick a password different from your current one.' })
    if (m.password && currentPassword !== m.password) return bad({ currentPassword: 'That password is not right.' })
    db.members.save(db.members.all().map((x) => (x.id === m.id ? { ...x, password: newPassword } : x)))
    return new HttpResponse(null, { status: 204 })
  }),

  // Members the mock login created on the fly have no password; any non-empty one then works.
  http.delete(`${API_URL}/me`, async ({ request }) => {
    const m = db.memberFromRequest(request)
    if (!m) return apiError(401, 'unauthorized', 'Log in to continue.')
    const { password } = (await request.json()) as DeleteAccountRequest
    if (!password) return apiError(422, 'invalid_field', 'Check the highlighted fields.', { password: 'Enter your password.' })
    if (m.password && password !== m.password) {
      return apiError(422, 'invalid_field', 'Check the highlighted fields.', { password: 'That password is not right.' })
    }
    db.removeMember(m.id)
    return new HttpResponse(null, { status: 204 })
  }),
]
