import { screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderApp } from './render'

const fix = (latitude: number, longitude: number) => ({ coords: { latitude, longitude, accuracy: 10 }, timestamp: Date.now() }) as GeolocationPosition
const refuse = (code: number) => (_ok: PositionCallback, fail: PositionErrorCallback) => fail({ code } as GeolocationPositionError)

/** The first call is the app asking on load (refused here, so the map starts at Champaign); the next is the GPS button. */
function stubGps(button: (ok: PositionCallback, fail: PositionErrorCallback) => void) {
  const getCurrentPosition = vi.fn().mockImplementationOnce(refuse(1)).mockImplementation(button)
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } })
  return getCurrentPosition
}

describe('Add a spot: Use my GPS', () => {
  afterEach(() => vi.unstubAllGlobals())

  // Protects: GPS fills the coordinates and moves the map to the pin. Failed when the pin dropped off screen and the
  // map stayed where it was, so it looked like nothing happened.
  it('drops the pin at my location and moves the map there', async () => {
    let answer: PositionCallback = () => {}
    stubGps((ok) => { answer = ok })
    const { user } = renderApp('/add?step=1')
    await user.click(await screen.findByRole('button', { name: 'Use my GPS' }))
    expect(screen.getByRole('button', { name: 'Finding you…' })).toBeDisabled()

    answer(fix(37, -84.9))
    expect(await screen.findByLabelText('Latitude')).toHaveTextContent('37.0000')
    expect(screen.getByLabelText('Longitude')).toHaveTextContent('-84.9000')
    await waitFor(() => expect(screen.getByTestId('map').dataset.center).toBe('37,-84.9'))
    expect(screen.getByText('Pin dropped at your location')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Use my GPS' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled()
  })

  // Protects: each way it can fail says so, instead of every failure reading as "blocked" (or nothing showing at all).
  it.each([
    [1, /blocked for this site/],
    [2, /couldn't find its location/],
    [3, /took too long/],
  ])('says why when location fails with code %i', async (code, message) => {
    stubGps(refuse(code))
    const { user } = renderApp('/add?step=1')
    await user.click(await screen.findByRole('button', { name: 'Use my GPS' }))
    expect(await screen.findByText(message)).toBeVisible()
    expect(screen.getByLabelText('Latitude')).toHaveTextContent('—')
    expect(screen.getByRole('button', { name: 'Use my GPS' })).toBeEnabled()
  })

  // Protects: when the app already knows where the person is (the map's live dot), GPS uses it at once.
  it('uses the location the map already has without asking again', async () => {
    const getCurrentPosition = vi.fn((ok: PositionCallback) => ok(fix(39.5, -88.1)))
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } })
    const { user } = renderApp('/add?step=1')
    await waitFor(() => expect(getCurrentPosition).toHaveBeenCalledTimes(1)) // the app's own ask on load
    await user.click(await screen.findByRole('button', { name: 'Use my GPS' }))
    expect(screen.getByLabelText('Latitude')).toHaveTextContent('39.5000')
    expect(getCurrentPosition).toHaveBeenCalledTimes(1)
  })
})
