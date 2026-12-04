import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import type { SpotSummary } from '../src/api'
import CampgroundPreview from '../src/components/CampgroundPreview'

const campground: SpotSummary = {
  id: 'atlas:1', kind: 'campground', name: 'Test Camp', state: 'AK', lat: 63, lng: -150,
  estimatedBortle: 3, cellService: 'unknown', overnightParking: 'unknown', distanceMi: 1, free: null, rating: null,
  evidence: { carriers: [], report: 'unknown', nearbyTests: 0, parkingScope: null, parkingSource: null,
    referencePhotos: [{ url: 'https://cdn.recreation.gov/test.webp', caption: 'Campground entrance', credit: 'Park ranger', kind: 'operator_photo' }] },
}

it('uses the operator link and falls back to labeled imagery of the same pin if it breaks', () => {
  render(<CampgroundPreview spot={campground} />)
  const img = screen.getByRole('img', { name: 'Campground entrance' })
  expect(img).toHaveAttribute('src', 'https://cdn.recreation.gov/test.webp')
  fireEvent.error(img)
  const aerial = screen.getByRole('img', { name: /Aerial view/ })
  expect(screen.getByText('Aerial · USGS')).toBeVisible()
  const url = new URL(aerial.getAttribute('src')!)
  const [west, south, east, north] = url.searchParams.get('bbox')!.split(',').map(Number)
  const rad = Math.PI / 180
  expect((west + east) / 2 / 6378137 / rad).toBeCloseTo(campground.lng, 4)
  expect(Math.atan(Math.sinh((south + north) / 2 / 6378137)) / rad).toBeCloseTo(campground.lat, 4)
  fireEvent.error(aerial)
  expect(screen.queryByRole('img')).toBeNull()
})

it('prefers community photos in a selected pin and uses aerial imagery for older catalogue rows with no evidence', () => {
  const upload = { url: 'https://example.org/camp.jpg', caption: 'From the trail', credit: 'Community photo' }
  const { rerender } = render(<CampgroundPreview spot={campground} preferred={upload} />)
  fireEvent.error(screen.getByRole('img', { name: upload.caption }))
  expect(screen.getByRole('img', { name: 'Campground entrance' })).toBeVisible()
  rerender(<CampgroundPreview spot={{ ...campground, evidence: undefined }} />)
  expect(screen.getByRole('img', { name: /Aerial view/ })).toBeVisible()
})
