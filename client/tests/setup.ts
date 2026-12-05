import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest'
import { handlers } from '../src/mocks/handlers'
import { viewport } from './render'

// jsdom's File and FormData are not the ones Node's fetch understands, so a multipart upload would not survive the trip to MSW.
// Forms are still read by jsdom's FormData.
const JsdomFormData = globalThis.FormData
const NodeFormData = (await new Response('a=1', { headers: { 'content-type': 'application/x-www-form-urlencoded' } }).formData()).constructor as typeof FormData
// The client has no Node types, hence the computed module name.
globalThis.File = (await import(/* @vite-ignore */ ['node', 'buffer'].join(':'))).File
globalThis.FormData = class extends NodeFormData {
  constructor(form?: HTMLFormElement) {
    super()
    if (form) for (const [k, v] of new JsdomFormData(form)) this.append(k, v)
  }
}

// findBy and waitFor give up after 1 s by default. Cloudflare's build machines ran the suite about 40x slower
// than a laptop, and the waits after logging in timed out there, so allow the same headroom as testTimeout.
configure({ asyncUtilTimeout: 10000 })

// Leaflet cannot draw in jsdom: tests swap the map for buttons, one per pin (see tests/mapStub.tsx).
vi.mock('../src/components/SpotMap', async () => await import('./mapStub'))

export const server = setupServer(
  ...handlers,
  http.get('https://djlorenz.github.io/astronomy/binary_tiles/*', () => new HttpResponse(null, { status: 503 })),
  http.get('https://geocoding-api.open-meteo.com/v1/search', ({ request }) => {
    const name = new URL(request.url).searchParams.get('name')
    return HttpResponse.json(
      name === 'Peoria'
        ? { results: [
            { country_code: 'US', name: 'Peoria', admin1: 'Arizona', latitude: 33.58, longitude: -112.24 },
            { country_code: 'US', name: 'Peoria', admin1: 'Illinois', latitude: 40.69, longitude: -89.59 },
          ] }
        : {},
    )
  }),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('sw.welcomed', '1') // the one-time welcome would cover every page; tests/welcome.test.tsx shows it
  viewport({ mobile: false, dark: false })
  window.history.replaceState(null, '', '/')
})
afterEach(() => { cleanup(); server.resetHandlers() })
afterAll(() => server.close())
