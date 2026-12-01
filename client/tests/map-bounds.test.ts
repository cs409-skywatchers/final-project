import { expect, it } from 'vitest'
import { inBounds } from '../src/lib/mapBounds'

it('keeps Aleutian pins in view across the date line and in repeated worlds', () => {
  for (const [west, east] of [[170, 190], [170, -170], [-190, -170], [530, 550]]) {
    const bounds = { south: 50, north: 54, west, east }
    for (const lng of [-179, 179]) expect(inBounds({ lat: 52, lng }, bounds)).toBe(true)
    expect(inBounds({ lat: 52, lng: -150 }, bounds)).toBe(false)
    expect(inBounds({ lat: 60, lng: -179 }, bounds)).toBe(false)
  }
})
