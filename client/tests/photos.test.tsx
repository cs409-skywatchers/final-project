import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp } from './render'

describe('Photos page', () => {
  it('shows Night and Daytime tabs, with camera settings under each Night photo', async () => {
    const { user } = renderApp('/spots/atlas%3A233496/photos')
    expect(await screen.findByRole('heading', { name: 'Photos from Forrest W. Bo Wood' })).toBeVisible()
    expect(screen.getByRole('tab', { name: 'Night sky · 31' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getAllByText('f/2.8 · 20s · ISO 3200').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Sony A7 III · 20mm · f/1.8 · 15s · ISO 3200').length).toBeGreaterThan(0)

    await user.click(screen.getByRole('tab', { name: 'Daytime access · 4' }))
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(4)
    expect(screen.queryByText('f/2.8 · 20s · ISO 3200')).toBeNull()
  })

  it('shows an empty state for a Spot with no photos', async () => {
    renderApp('/spots/nps-lot%3A5611A731-AD8A-49D5-8354-B81EC90E364B/photos')
    expect(await screen.findByRole('heading', { name: 'No photos yet' })).toBeVisible()
    expect(screen.queryByRole('tab')).toBeNull()
  })
})
