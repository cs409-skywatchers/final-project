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

    expect(screen.getByText('3 spots in map area')).toBeVisible()
    expect(names()).toEqual(before.slice(0, 3)) // Wilborn Creek, Forrest W. Bo Wood and Sullivan Marina are the ones in view
    expect(screen.getAllByRole('listitem')[1]).toHaveTextContent('44 mi away') // still measured from the start, as before

    await user.type(screen.getByRole('textbox', { name: /Search a town/ }), '39.1, -88.2{Enter}')
    expect(await screen.findByRole('heading', { name: /distances from 39\.10, -88\.20/ })).toBeVisible()
    expect(screen.queryByText(/in map area/)).toBeNull()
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
