import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp, viewport } from './render'

describe('Spot page', () => {
  it('opens from a pin or card and shows highlights, ground details, rating bars, Field updates and Reviews', async () => {
    const { user } = renderApp('/')
    await user.click(await screen.findByRole('button', { name: 'Pin Forrest W. Bo Wood' }))
    await user.click(screen.getByRole('link', { name: /View spot/ }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Forrest W. Bo Wood' })).toBeVisible()
    expect(screen.getByText('Estimated Bortle 4.5')).toBeVisible()
    expect(screen.getByRole('img', { name: /^Darkness \d\.\d out of 5$/ })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Getting there' })).toBeVisible()
    const updates = screen.getByRole('heading', { name: 'Field status' }).closest('section')!
    expect(within(updates).getAllByRole('listitem').length).toBeGreaterThan(0)
    const reviews = screen.getAllByRole('listitem').filter((li) => li.classList.contains('review'))
    expect(reviews.length).toBeGreaterThan(0)
  })

  it('says what is unknown and that a Spot has no Reviews', async () => {
    renderApp('/spots/nps-lot%3A5611A731-AD8A-49D5-8354-B81EC90E364B')
    expect(await screen.findByRole('heading', { level: 1, name: 'Visitor Center Parking Lot' })).toBeVisible()
    expect(screen.getAllByRole('button', { name: 'Unknown: been here? Let others know' }).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'No reviews yet. Be the first' })).toBeVisible()
  })

  it('lays out one column on a phone: stats row, centred title and a Get directions bar', async () => {
    viewport({ mobile: true, dark: false })
    renderApp('/spots/atlas%3A233496')
    expect(await screen.findByRole('heading', { level: 1, name: 'Forrest W. Bo Wood' })).toBeVisible()
    expect(screen.getByText('est. darkness')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Get directions' })).toBeVisible()
    expect(screen.queryByRole('complementary', { name: 'At a glance' })).toBeNull()
  })

  it('says so when the Spot does not exist', async () => {
    renderApp('/spots/atlas%3Anope')
    expect(await screen.findByRole('heading', { name: 'We could not find this Spot' })).toBeVisible()
  })
})
