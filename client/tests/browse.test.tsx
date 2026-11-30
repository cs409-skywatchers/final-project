import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp, viewport } from './render'

const cards = () => within(screen.getByRole('region', { name: 'Spots' })).getAllByRole('listitem')

describe('Browse', () => {
  it('lists Spots within 100 mi darkest first then nearest, as cards and as pins', async () => {
    renderApp('/')
    expect(await screen.findByText('11 dark-sky spots')).toBeVisible()
    const names = cards().map((c) => within(c).getAllByRole('link')[0].textContent)
    expect(names[0]).toContain('Wilborn Creek (Group Camp)') // Bortle 4, the darkest
    expect(names[1]).toContain('Forrest W. Bo Wood') // Bortle 4.5, then the nearest of them
    expect(names[10]).toContain('Visitor Center Parking Lot') // Bortle 8, the last
    expect(names[1]).toMatch(/Estimated Bortle 4\.5.*Overnight parking yes.*Cell service yes/)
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
    await user.click(screen.getByRole('button', { name: 'Overnight parking' }))
    expect(await screen.findByText('5 dark-sky spots')).toBeVisible()
    expect(screen.getByText(/4 more with unknown Overnight parking/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Overnight parking' }))
    await user.click(screen.getByRole('button', { name: 'Cell service' }))
    expect(await screen.findByText('4 dark-sky spots')).toBeVisible()
    expect(screen.getByText(/4 more with unknown Cell service/)).toBeVisible()
  })

  it('on a phone switches between list and map, and shows the selected pin in a bottom card', async () => {
    viewport({ mobile: true, dark: false })
    const { user } = renderApp('/')
    await screen.findByText(/11 dark-sky spots · darkest first/)
    await user.click(screen.getByRole('button', { name: 'Map' }))
    await user.click(screen.getByRole('button', { name: 'Pin Lone Point' }))
    const card = screen.getByRole('link', { name: /Lone Point.*View spot/ })
    expect(card).toHaveAttribute('href', '/spots/atlas%3A233541')
    expect(screen.getByRole('button', { name: 'List' })).toBeVisible()
  })
})
