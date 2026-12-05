import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp } from './render'

describe('Photos page', () => {
  // Protects: the grid shows every photo the Spot page gallery has (operator photos and the aerial view included),
  // and any tile opens that photo in the viewer. Fails when the grid shows only Members' uploads, or tiles do nothing.
  it('shows every photo of the Spot, filters by tab, and opens any tile in the viewer', async () => {
    const { user } = renderApp('/spots/atlas%3A10001451/photos')
    expect(await screen.findByRole('heading', { name: 'Photos from Steel Creek Campground' })).toBeVisible()
    expect(screen.getByRole('tab', { name: 'All · 5' })).toHaveAttribute('aria-selected', 'true')
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(5)

    await user.click(screen.getByRole('button', { name: /^Open photo 3 of 5: Shaded sites/ }))
    const viewer = screen.getByRole('dialog', { name: 'Photos of Steel Creek Campground' })
    expect(within(viewer).getByText('3 / 5')).toBeVisible()
    await user.keyboard('{Escape}')

    await user.click(screen.getByRole('tab', { name: /^Daytime and aerial/ }))
    await user.click(screen.getByRole('button', { name: /Aerial view of the pin$/ }))
    expect(within(screen.getByRole('dialog')).getByRole('img', { name: 'Aerial view of the pin' })).toBeVisible()
  })

  it('always has the aerial view, even before anyone posts a photo', async () => {
    renderApp('/spots/nps-lot%3A5611A731-AD8A-49D5-8354-B81EC90E364B/photos')
    expect(await screen.findByRole('button', { name: /Aerial view of the pin$/ })).toBeVisible()
  })
})
