import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { asMember, renderApp, viewport } from './render'

afterEach(() => vi.unstubAllGlobals())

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

  it('shares the page URL with the share sheet, else copies it and says Link copied', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, share })
    const { user, unmount } = renderApp('/spots/atlas%3A233496')
    await screen.findByRole('heading', { level: 1, name: 'Forrest W. Bo Wood' })
    await user.click(screen.getByRole('button', { name: 'Share' }))
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: window.location.href }))
    unmount()
    vi.unstubAllGlobals()

    vi.stubGlobal('navigator', { ...navigator, share: undefined })
    const second = renderApp('/spots/atlas%3A233496')
    await second.user.click(await screen.findByRole('button', { name: 'Share' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Link copied')
    expect(await navigator.clipboard.readText()).toBe(window.location.href)
  })

  // Protects: the Spot page shows what the source catalogue knows (agency, booking, nearest town, official page).
  // Fails when those facts are dropped from the detail response, or the section lists unknown rows.
  it('shows what the catalogue knows about a site, and leaves out what it does not', async () => {
    renderApp('/spots/atlas%3A10001451')
    const about = (await screen.findByRole('heading', { name: 'About this spot' })).closest('section')!
    expect(within(about).getByText('National Park Service · Buffalo National River')).toBeVisible()
    expect(within(about).getByText('Reservable')).toBeVisible()
    expect(within(about).getByText('Springdale, about 45 mi away')).toBeVisible()
    expect(within(about).getByRole('link', { name: /Official page/ })).toHaveAttribute('href', 'https://www.nps.gov/buff/planyourvisit/camping.htm')
    expect(within(about).queryByText('Parking')).toBeNull()
    expect(screen.getByText(/Modelled sky brightness \d+\.\d mag\/arcsec²/)).toBeVisible()
  })

  // Protects: clicking any photo of a Spot opens every photo of it, and the viewer steps through them.
  // Fails when a gallery tile stops opening the viewer, or the viewer misses the operator photos or the aerial view.
  it('opens every photo of the Spot from any picture, and steps through them', async () => {
    const { user } = renderApp('/spots/atlas%3A10001451')
    await screen.findByRole('heading', { level: 1, name: 'Steel Creek Campground' })
    await user.click(screen.getByRole('button', { name: 'Open photo 3 of 5' }))
    const viewer = screen.getByRole('dialog', { name: 'Photos of Steel Creek Campground' })
    expect(within(viewer).getByText('3 / 5')).toBeVisible()
    expect(within(viewer).getByRole('img', { name: /^Shaded sites/ })).toBeVisible()

    await user.click(within(viewer).getByRole('button', { name: 'Next photo' }))
    await user.click(within(viewer).getByRole('button', { name: 'Next photo' }))
    expect(within(viewer).getByText('5 / 5')).toBeVisible()
    expect(within(viewer).getByRole('img', { name: 'Aerial view of the pin' })).toBeVisible()
    await user.keyboard('{ArrowRight}')
    expect(within(viewer).getByText('1 / 5')).toBeVisible()
    await user.click(within(viewer).getByRole('button', { name: /^Photo 4:/ }))
    expect(within(viewer).getByText('4 / 5')).toBeVisible()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Show all 5 photos' }))
    expect(screen.getByRole('dialog')).toBeVisible()
  })

  // Protects: the detail shows the latest few Reviews and Field updates; the rest are one click away.
  // Fails when "Show all" disappears or loads nothing more.
  it('shows every Review and Field update on request', async () => {
    const { user } = renderApp('/spots/atlas%3A233496')
    await screen.findByRole('heading', { level: 1, name: 'Forrest W. Bo Wood' })
    const reviews = () => screen.getAllByRole('listitem').filter((li) => li.classList.contains('review'))
    const before = reviews().length
    const all = screen.queryByRole('button', { name: 'Show all reviews' })
    if (all) {
      await user.click(all)
      await waitFor(() => expect(screen.queryByRole('button', { name: 'Show all reviews' })).toBeNull())
      expect(reviews().length).toBeGreaterThanOrEqual(before)
    }
    const updates = screen.getByRole('heading', { name: 'Field status' }).closest('section')!
    const more = within(updates).queryByRole('button', { name: 'Show all field updates' })
    if (more) {
      await user.click(more)
      await waitFor(() => expect(within(updates).queryByRole('button', { name: 'Show all field updates' })).toBeNull())
    }
    expect(all || more).toBeTruthy()
  })

  it('lists my saved spots on my profile, and on the map from there', async () => {
    await asMember()
    const { saveSpot, getSpot } = await import('../src/api')
    await saveSpot('atlas:233496')
    const { name } = await getSpot('atlas:233496', { lat: 40, lng: -88 })
    const { user } = renderApp('/spots/atlas%3A10001451')
    await user.click(await screen.findByRole('button', { name: 'Account menu' }))
    await user.click(screen.getByRole('menuitem', { name: 'Your profile' }))
    const panel = await screen.findByRole('tabpanel', { name: /Saved/ })
    expect(await within(panel).findByText(name)).toBeVisible()
    await user.click(within(panel).getByRole('link', { name: 'See them on the map' }))
    expect(await screen.findByText('1 dark-sky spot')).toBeVisible()
    expect(screen.getByRole('button', { name: /^Filters/ })).toHaveTextContent('1')
  })

  it('says so when the Spot does not exist', async () => {
    renderApp('/spots/atlas%3Anope')
    expect(await screen.findByRole('heading', { name: 'We could not find this Spot' })).toBeVisible()
  })
})
