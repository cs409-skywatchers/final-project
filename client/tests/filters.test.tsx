import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { openFilters, renderApp } from './render'

describe('Filters panel', () => {
  // Protects: Filters expands in place (not a modal) with the five filters and a count of what is on. Fails when it opens a dialog or holds other controls.
  it('expands from the Filters button, labelled with how many are on', async () => {
    const { user } = renderApp('/?bortle=5&parking=yes')
    await screen.findByText('0 dark-sky spots')
    const button = screen.getByRole('button', { name: 'Filters · 2' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    await user.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(screen.queryByRole('dialog')).toBeNull()
    const panel = within(screen.getByRole('group', { name: 'Filters' }))
    expect(panel.getByRole('group', { name: 'Estimated Bortle' })).toBeVisible()
    expect(panel.getByRole('button', { name: 'Overnight parking' })).toHaveAttribute('aria-pressed', 'true')
    expect(panel.getByRole('button', { name: 'Cell service' })).toBeVisible()
    expect(panel.getByRole('combobox', { name: 'Distance' })).toBeVisible()
    expect(panel.getByRole('button', { name: 'Saved only' })).toBeVisible()
  })

  // Protects: the footer count follows the filters, Clear all resets, and Esc or an outside click collapse. Fails when any of them stops working.
  it('shows a live count, clears all, and collapses on Esc or an outside click', async () => {
    const { user } = renderApp('/')
    await screen.findByText('11 dark-sky spots')
    await openFilters(user)
    const panel = () => screen.getByRole('group', { name: 'Filters' })
    expect(within(panel()).getByRole('button', { name: 'Show 11 spots' })).toBeVisible()
    await user.click(within(panel()).getByRole('button', { name: '≤ 5' }))
    expect(await within(panel()).findByRole('button', { name: 'Show 9 spots' })).toBeVisible()
    await user.click(within(panel()).getByRole('button', { name: 'Overnight parking' }))
    expect(await within(panel()).findByRole('button', { name: /^Show \d spots$/ })).not.toHaveTextContent('Show 9 spots')

    await user.click(within(panel()).getByRole('button', { name: 'Clear all' }))
    expect(await within(panel()).findByRole('button', { name: 'Show 11 spots' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Filters' })).toBeVisible()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('group', { name: 'Filters' })).toBeNull()
    await openFilters(user)
    fireEvent.mouseDown(screen.getByRole('heading', { level: 1 }))
    expect(screen.queryByRole('group', { name: 'Filters' })).toBeNull()
  })

  // Protects: the filters the schema supports (spots.kind, entrance_fee) reach the server and narrow the list.
  // Fails when a Type of spot or Free entry chip does nothing, or several kinds do not combine.
  it('filters by type of spot and confirmed free entry', async () => {
    const { user } = renderApp('/')
    await screen.findByText('11 dark-sky spots') // 9 campgrounds and 2 parking lots within 100 mi
    await openFilters(user)
    const types = screen.getByRole('group', { name: 'Type of spot' })
    await user.click(within(types).getByRole('button', { name: 'Parking lot' }))
    expect(await screen.findByText('2 dark-sky spots')).toBeVisible()
    await user.click(within(types).getByRole('button', { name: 'Campground' }))
    expect(await screen.findByText('11 dark-sky spots')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Filters · 1' })).toBeVisible()
    await user.click(within(types).getByRole('button', { name: 'Parking lot' }))
    await user.click(within(types).getByRole('button', { name: 'Campground' }))
    await user.click(screen.getByRole('button', { name: 'Free entry' }))
    expect(await screen.findByText('0 dark-sky spots')).toBeVisible() // no fee confirmed free near Champaign
    await user.selectOptions(screen.getByRole('combobox', { name: 'Distance' }), 'any')
    expect(await screen.findByText('333 dark-sky spots')).toBeVisible() // every Spot in the catalogue with a confirmed-free fee
  })
})
