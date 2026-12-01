import type { ApiErrorBody } from './contract'
import { API_URL, TOKEN_KEY } from './config'

export class ApiError extends Error {
  status: number
  code: string
  fields: Record<string, string>
  constructor(status: number, body: ApiErrorBody['error']) {
    super(body.message)
    this.status = status
    this.code = body.code
    this.fields = body.fields ?? {}
  }
}

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (token: string | null) =>
  token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY)

interface Options {
  method?: string
  body?: unknown
  query?: object
  signal?: AbortSignal
}

export async function request<T>(path: string, { method = 'GET', body, query, signal }: Options = {}): Promise<T> {
  const url = new URL(API_URL + path)
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined) url.searchParams.set(k, String(v))
  const headers: Record<string, string> = {}
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  const multipart = body instanceof FormData // the browser sets the multipart boundary itself
  if (body !== undefined && !multipart) headers['Content-Type'] = 'application/json'
  const res = await fetch(url, { method, headers, signal, body: body === undefined ? undefined : multipart ? body : JSON.stringify(body) })
  if (res.status === 204) return undefined as T
  const json = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, json?.error ?? { code: 'unknown', message: res.statusText })
  return json as T
}
