import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { openFilters, renderApp } from './render'

afterEach(() => { delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView })

describe('Map and list stay in step', () => {
  // Protects: resting the pointer on a pin brings that Spot's card into view in the list.
  // Fails when a pin hover only lights the card without scrolling the list to it.
  it('scrolls the list to the card of the pin under the pointer', async () => {
    const scrolled: Element[] = []
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) { scrolled.push(this) })
    const { user } = renderApp('/')
    await screen.findByText('11 dark-sky spots')
    await user.hover(screen.getByRole('button', { name: 'Pin Forrest W. Bo Wood' }))
    await waitFor(() => expect(scrolled.at(-1)).toHaveAttribute('data-spot-id', 'atlas:233496'))
    expect(scrolled.at(-1)).toHaveClass('is-hover')
  })

  // Protects: the coverage filter takes several carriers at once and keeps Spots predicted for any of them.
  it('filters by several carriers at once', async () => {
    const { user } = renderApp('/')
    await screen.findByText('11 dark-sky spots')
    await openFilters(user)
    await user.click(screen.getByRole('button', { name: /^Predicted outdoor coverage/ }))
    const list = screen.getByRole('listbox', { name: 'Predicted outdoor coverage' })
    expect(list).toHaveAttribute('aria-multiselectable', 'true')
    const names = within(list).getAllByRole('option').map((o) => o.textContent!.replace('✓', '')).filter((n) => n !== 'Any predicted carrier')
    expect(names.length).toBeGreaterThan(1)
    await user.click(within(list).getByRole('option', { name: names[0] }))
    const one = Number((await screen.findByText(/^\d+ dark-sky spots?$/)).textContent!.split(' ')[0])
    await user.click(within(list).getByRole('option', { name: names[1] }))
    expect(within(list).getByRole('option', { name: names[0] })).toHaveAttribute('aria-selected', 'true')
    expect(within(list).getByRole('option', { name: names[1] })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('button', { name: `Predicted outdoor coverage: ${names[0]}, ${names[1]}` })).toBeVisible()
    await waitFor(() => expect(Number(screen.getByText(/^\d+ dark-sky spots?$/).textContent!.split(' ')[0])).toBeGreaterThanOrEqual(one))

    await user.click(within(list).getByRole('option', { name: 'Any predicted carrier' }))
    expect(within(list).getByRole('option', { name: names[0] })).toHaveAttribute('aria-selected', 'false')
  })
})
