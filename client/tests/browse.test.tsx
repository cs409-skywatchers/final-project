import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { openFilters, renderApp, viewport } from './render'

const cards = () => within(screen.getByRole('region', { name: 'Spots' })).getAllByRole('listitem')

describe('Browse', () => {
  it('lists Spots within 100 mi darkest first then nearest, as cards and as pins', async () => {
    renderApp('/')
    expect(await screen.findByText('11 dark-sky spots')).toBeVisible()
    const names = cards().map((c) => within(c).getAllByRole('link')[0].textContent)
    expect(names[0]).toContain('Wilborn Creek (Group Camp)') // Bortle 4, the darkest
    expect(names[1]).toContain('Forrest W. Bo Wood') // Bortle 4.5, then the nearest of them
    expect(names[10]).toContain('Visitor Center Parking Lot') // Bortle 8, the last
    expect(names[1]).toMatch(/Estimated Bortle 4\.5.*Overnight parking unknown.*Cell service unknown/)
    expect(names[1]).toMatch(/44 mi away/)
    expect(screen.getAllByRole('button', { name: /^Pin / })).toHaveLength(11)
  })

  it('shows 30 cards with Show more', async () => {
    const { user } = renderApp('/?dist=any')
    await screen.findByRole('button', { name: 'Show more' })
    expect(cards()).toHaveLength(30)
    await user.click(screen.getByRole('button', { name: 'Show more' }))
    expect(cards()).toHaveLength(60)
  })

  it('narrows by Bortle and distance, and Clear filters restores the Spots', async () => {
    const { user } = renderApp('/')
    await screen.findByText('11 dark-sky spots')
    await openFilters(user)
    await user.click(screen.getByRole('button', { name: '≤ 5' }))
    expect(await screen.findByText('9 dark-sky spots')).toBeVisible()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Distance' }), '50')
    expect(await screen.findByText('3 dark-sky spots')).toBeVisible()
    await user.click(screen.getByRole('button', { name: '≤ 3' }))
    expect(await screen.findByRole('heading', { name: 'No exact matches' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(await screen.findByText('11 dark-sky spots')).toBeVisible()
  })

  it('filters to "yes" answers and says how many Spots are hidden as unknown', async () => {
    const { user } = renderApp('/')
    await screen.findByText('11 dark-sky spots')
    await openFilters(user)
    await user.click(screen.getByRole('button', { name: 'Overnight parking' }))
    expect(await screen.findByText('0 dark-sky spots')).toBeVisible()
    expect(screen.getByText(/11 more with unknown Overnight parking/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Overnight parking' }))
    await user.click(screen.getByRole('button', { name: 'Cell service' }))
    expect(await screen.findByText('0 dark-sky spots')).toBeVisible()
    expect(screen.getByText(/11 more with unknown Cell service/)).toBeVisible()
  })

  it('shows a modeled carrier on sites with unknown on-site reception', async () => {
    const { user } = renderApp('/')
    await screen.findByText('11 dark-sky spots')
    await openFilters(user)
    await user.click(screen.getByRole('button', { name: /^Predicted outdoor coverage/ }))
    await user.click(within(screen.getByRole('listbox', { name: 'Predicted outdoor coverage' })).getByRole('option', { name: 'Verizon' }))
    await user.keyboard('{Escape}')
    expect(await screen.findByRole('button', { name: 'Pin Forrest W. Bo Wood' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Cell service' }))
    expect(await screen.findByRole('heading', { name: 'No exact matches' })).toBeVisible()
  })

  it('on a phone is map-first with the list in a sheet, Filters in a bottom sheet, and the selected pin in a bottom card', async () => {
    viewport({ mobile: true, dark: false })
    const { user } = renderApp('/')
    const sheet = screen.getByRole('region', { name: 'Spots' })
    expect(await screen.findByText('11 dark-sky spots')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Map' })).toBeNull() // the List/Map toggle is gone
    expect(sheet).toHaveAttribute('data-snap', 'half')
    await user.click(within(sheet).getByRole('button', { name: 'Resize list' }))
    expect(sheet).toHaveAttribute('data-snap', 'full')
    await user.click(within(sheet).getByRole('button', { name: 'Resize list' }))
    expect(sheet).toHaveAttribute('data-snap', 'peek')

    await user.click(screen.getByRole('button', { name: 'Resize list' }))
    await user.click(screen.getByRole('button', { name: 'Filters' }))
    await user.click(screen.getByRole('button', { name: '≤ 4' }))
    expect(await screen.findByRole('button', { name: 'Filters · 1' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: /^Show \d+ spots?$/ }))
    expect(screen.queryByRole('group', { name: 'Filters' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Pin Wilborn Creek (Group Camp)' }))
    expect(await screen.findByRole('link', { name: /View spot/ })).toBeVisible()
    expect(sheet).toHaveAttribute('data-snap', 'peek')
  })
})
