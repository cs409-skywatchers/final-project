import { http, HttpResponse } from 'msw'
import type { AuthResponse, DeleteAccountRequest, LoginRequest, SignupRequest } from '../../api/contract'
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
