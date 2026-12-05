import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { asMember, renderApp } from './render'

const accountPill = () => within(screen.getByRole('group', { name: 'Account' }))

describe('Floating bars', () => {
  // Protects: Browse has two floating bars and no full-width header. Fails when the old banner returns or a control moves.
  it('floating bars hold the logo, search and Filters, and Add a spot, theme and account', async () => {
    renderApp('/')
    await screen.findByText('11 dark-sky spots')
    expect(screen.queryByRole('banner')).toBeNull()
    const bar = within(screen.getByRole('group', { name: 'Search and filters' }))
    expect(bar.getByRole('link', { name: 'skywindow' })).toBeVisible()
    expect(bar.getByRole('combobox', { name: /Search a town/ })).toBeVisible()
    expect(bar.getByRole('button', { name: 'Use my location' })).toBeVisible()
    expect(bar.getByRole('button', { name: 'Filters' })).toBeVisible()
    expect(accountPill().getByRole('button', { name: 'Add a spot' })).toBeVisible()
    expect(accountPill().getByRole('button', { name: 'Switch to dark theme' })).toBeVisible()
    expect(accountPill().getByRole('button', { name: 'Account menu' })).toBeVisible()
  })

  // Protects: the inner pages swap the header for a Back button plus the account pill. Fails when a page keeps a header or loses the pill.
  it.each([
    ['Spot', '/spots/atlas%3A233496', '/'],
    ['Photos', '/spots/atlas%3A233496/photos', '/spots/atlas%3A233496'],
    ['Review', '/spots/atlas%3A233496/review', '/spots/atlas%3A233496'],
    ['Add', '/add?step=1', '/'],
  ])('back button and account pill replace the header on %s', async (_name, route, back) => {
    await asMember()
    renderApp(route)
    expect(await screen.findByRole('link', { name: 'Back' })).toHaveAttribute('href', back)
    expect(screen.queryByRole('banner')).toBeNull()
    expect(accountPill().getByRole('button', { name: 'Account menu' })).toBeVisible()
  })
})
