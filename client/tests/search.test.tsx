import { screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderApp } from './render'

const searchBox = () => screen.getByRole('textbox', { name: /Search a town/ })
const firstDistance = async () => (await screen.findAllByText(/ mi away/))[0].textContent

afterEach(() => vi.unstubAllGlobals())

describe('Starting point', () => {
  it('moves to typed coordinates and recalculates distances', async () => {
    const { user } = renderApp('/')
    expect(await firstDistance()).toContain('45 mi away')
    await user.type(searchBox(), '39.1, -88.2{Enter}')
    expect(await screen.findByRole('heading', { name: /distances from 39\.10, -88\.20/ })).toBeVisible()
    expect(await firstDistance()).not.toContain('45 mi away')
  })

  it('picks the nearest match for a town name, with its state', async () => {
    const { user } = renderApp('/')
    await user.type(searchBox(), 'Peoria{Enter}')
    expect(await screen.findByRole('heading', { name: 'Darkest first · distances from Peoria, Illinois' })).toBeVisible()
  })

  it('honors a requested state even when another match is closer', async () => {
    const { user } = renderApp('/')
    await user.type(searchBox(), 'Peoria, AZ{Enter}')
    expect(await screen.findByRole('heading', { name: 'Darkest first · distances from Peoria, Arizona' })).toBeVisible()
  })

  it('recentres the map on the new start after coordinates, a search or my location', async () => {
    const getCurrentPosition = vi.fn((ok) => ok({ coords: { latitude: 39.8, longitude: -89.6 } }))
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } })
    const { user } = renderApp('/')
    const centre = () => screen.getByTestId('map').dataset.center
    expect(centre()).toBe('40.1164,-88.2434')
    await user.type(searchBox(), '39.1, -88.2{Enter}')
    await waitFor(() => expect(centre()).toBe('39.1,-88.2'))
    await user.clear(searchBox())
    await user.type(searchBox(), 'Peoria{Enter}')
    await waitFor(() => expect(centre()).toBe('40.69,-89.59'))
    await user.click(screen.getByRole('button', { name: 'Use my location' }))
    await waitFor(() => expect(centre()).toBe('39.8,-89.6'))
  })

  it('says when a town is not found and keeps the starting point', async () => {
    const { user } = renderApp('/')
    await user.type(searchBox(), 'Nowhereville{Enter}')
    expect(await screen.findByRole('status')).toHaveTextContent(/couldn't find "Nowhereville"/)
    expect(screen.getByRole('heading', { name: /distances from Champaign/ })).toBeVisible()
  })

  it('uses my location, and explains when it is refused', async () => {
    const getCurrentPosition = vi.fn()
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } })
    const { user } = renderApp('/')
    await screen.findAllByText(/ mi away/)

    getCurrentPosition.mockImplementationOnce((ok) => ok({ coords: { latitude: 39.8, longitude: -89.6 } }))
    await user.click(screen.getByRole('button', { name: 'Use my location' }))
    expect(await screen.findByRole('heading', { name: /distances from your location/ })).toBeVisible()

    getCurrentPosition.mockImplementationOnce((_ok, fail) => fail({ code: 1 }))
    await user.click(screen.getByRole('button', { name: 'Use my location' }))
    expect(await screen.findByRole('status')).toHaveTextContent(/Location is blocked/)
  })
})
