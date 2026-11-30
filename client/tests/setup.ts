import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest'
import { handlers } from '../src/mocks/handlers'
import { viewport } from './render'

// Leaflet cannot draw in jsdom: tests swap the map for buttons, one per pin (see tests/mapStub.tsx).
vi.mock('../src/components/SpotMap', async () => await import('./mapStub'))

export const server = setupServer(
  ...handlers,
  http.get('https://geocoding-api.open-meteo.com/v1/search', ({ request }) => {
    const name = new URL(request.url).searchParams.get('name')
    return HttpResponse.json(
      name === 'Peoria'
        ? { results: [
            { name: 'Peoria', admin1: 'Arizona', latitude: 33.58, longitude: -112.24 },
            { name: 'Peoria', admin1: 'Illinois', latitude: 40.69, longitude: -89.59 },
          ] }
        : {},
    )
  }),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
beforeEach(() => {
  localStorage.clear()
  viewport({ mobile: false, dark: false })
  window.history.replaceState(null, '', '/')
})
afterEach(() => { cleanup(); server.resetHandlers() })
afterAll(() => server.close())
