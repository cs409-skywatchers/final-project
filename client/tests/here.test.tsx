import { act, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderApp } from './render'

const fix = (latitude: number, longitude: number) => ({ coords: { latitude, longitude, accuracy: 20 } }) as GeolocationPosition

describe('You are here', () => {
  afterEach(() => vi.unstubAllGlobals())

  // Protects: with location allowed, the map keeps showing where the person is, and the dot follows them without
  // reshuffling the list. Fails when the dot goes missing, stops following, or moves the distances' start point.
  it('shows my location on the map and follows it', async () => {
    let watcher: PositionCallback = () => {}
    const clearWatch = vi.fn()
    vi.stubGlobal('navigator', { geolocation: {
      getCurrentPosition: (ok: PositionCallback) => ok(fix(39.8, -89.6)),
      watchPosition: (ok: PositionCallback) => { watcher = ok; return 7 },
      clearWatch,
    } })
    const { unmount } = renderApp('/')
    expect(await screen.findByRole('img', { name: 'Your location' })).toHaveAttribute('data-at', '39.8,-89.6')
    act(() => watcher(fix(39.9, -89.5)))
    expect(screen.getByRole('img', { name: 'Your location' })).toHaveAttribute('data-at', '39.9,-89.5')
    expect(screen.getByRole('heading', { name: 'Darkest first · distances from your location' })).toBeVisible()
    expect(screen.getByTestId('map').dataset.center).toBe('39.8,-89.6')
    unmount()
    expect(clearWatch).toHaveBeenCalledWith(7)
  })

  // Protects: no dot when the person refuses location.
  it('shows no dot when location is refused', async () => {
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: (_ok: PositionCallback, fail: PositionErrorCallback) => fail({ code: 1 } as GeolocationPositionError) } })
    renderApp('/')
    await screen.findByText('11 dark-sky spots')
    expect(screen.queryByRole('img', { name: 'Your location' })).toBeNull()
  })
})
