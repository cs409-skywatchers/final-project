import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp } from './render'

const names = () => within(screen.getByRole('region', { name: 'Spots' })).getAllByRole('listitem').map((c) => within(c).getAllByRole('link')[0].textContent)

describe('Map area', () => {
  // Protects: moving the map lists the Spots in view with distances from the start; a new start returns to the distance list.
  // Fails when the list ignores the bounds, distances are re-measured from the map, or the area outlives a new start.
  it('moving the map lists the Spots in view, keeps distances from the start, and a new town search leaves it', async () => {
    const { user } = renderApp('/')
    await screen.findByText('11 dark-sky spots')
    const before = names()
    await user.click(screen.getByRole('button', { name: 'Move the map' }))

    expect(screen.getByText('3 spots · distances from Champaign')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Darkest first · in this map area' })).toBeVisible()
    expect(names()).toEqual(before.slice(0, 3)) // Wilborn Creek, Forrest W. Bo Wood and Sullivan Marina are the ones in view
    expect(screen.getAllByRole('listitem')[1]).toHaveTextContent('44 mi away') // still measured from the start, as before

    await user.type(screen.getByRole('combobox', { name: /Search a town/ }), '39.1, -88.2{Enter}')
    expect(await screen.findByRole('heading', { name: /distances from 39\.10, -88\.20/ })).toBeVisible()
    expect(screen.queryByText(/in this map area/)).toBeNull()
  })

  // Protects: the map area loads Spots past the distance filter (as on Airbnb), with distances still from the start point.
  // Fails when panning only filters what the start point loaded, or distances are measured from the map's center.
  it('moving the map far from the start loads the Spots there', async () => {
    const { user } = renderApp('/')
    await screen.findByText('11 dark-sky spots') // within the default 100 mi of Champaign
    await user.click(screen.getByRole('button', { name: 'Move the map to Lake Cumberland' }))
    expect(await screen.findByText('6 spots · distances from Champaign')).toBeVisible()
    expect(names().some((n) => n?.includes('Kendall Campground'))).toBe(true)
    expect(screen.getByRole('button', { name: 'Pin Kendall Campground' })).toBeInTheDocument()
    const kendall = screen.getAllByRole('listitem').find((c) => c.textContent?.includes('Kendall Campground'))!
    expect(kendall).toHaveTextContent('280 mi away')
  })

  // Protects: hovering a pin lights its card. Fails when the list ignores the map's hover.
  it('hovering a pin highlights its card', async () => {
    const { user } = renderApp('/')
    await screen.findByText('11 dark-sky spots')
    const card = screen.getAllByRole('listitem')[1]
    const pin = screen.getByRole('button', { name: 'Pin Forrest W. Bo Wood' })
    await user.hover(pin)
    expect(card).toHaveClass('is-hover')
    await user.unhover(pin)
    expect(card).not.toHaveClass('is-hover')
  })

  // Protects: hovering a card lights its pin and a pin click still opens the peek card. Fails when the highlight sticks or selection breaks.
  it('hover highlights pin, and clicking a pin still opens the peek card', async () => {
    const { user } = renderApp('/')
    await screen.findByText('11 dark-sky spots')
    const pin = screen.getByRole('button', { name: 'Pin Forrest W. Bo Wood' })
    const card = screen.getAllByRole('listitem')[1] // Forrest W. Bo Wood, the second darkest
    await user.hover(card)
    expect(pin).toHaveAttribute('aria-current', 'true')
    await user.unhover(card)
    expect(pin).not.toHaveAttribute('aria-current')
    await user.click(pin)
    expect(screen.getByRole('link', { name: /View spot/ })).toBeVisible()
  })
})
