import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp } from './render'

type User = ReturnType<typeof renderApp>['user']

const login = async (user: User) => {
  const dialog = await screen.findByRole('dialog')
  await user.type(within(dialog).getByLabelText('Email'), 'sky@example.com')
  await user.type(within(dialog).getByLabelText('Password'), 'whatever')
  await user.click(within(dialog).getByRole('button', { name: 'Log in' }))
}
const next = (user: User) => user.click(screen.getByRole('button', { name: 'Next' }))

describe('Add a spot', () => {
  it('publishes a new spot that shows in Browse and opens its own page', async () => {
    const { user } = renderApp('/add?step=1&modal=login')
    await login(user)
    await user.click(await screen.findByRole('button', { name: 'Drop a pin on the map' }))
    await next(user)
    await user.type(screen.getByLabelText('Access tips'), 'Park at the gate.')
    await user.click(screen.getByRole('button', { name: /Roadside pullout/ }))
    await user.click(screen.getByRole('button', { name: 'Weak' }))
    await next(user)
    await user.click(screen.getByRole('button', { name: /Flat grass/ }))
    await user.click(screen.getByRole('button', { name: 'North' }))
    await user.click(screen.getByRole('button', { name: 'Wildlife' }))
    await next(user)
    await user.type(screen.getByLabelText('Spot name'), 'Sangamon River overlook')
    await user.click(screen.getByRole('button', { name: 'Publish spot' }))

    expect(await screen.findByRole('heading', { name: 'Your spot is live' })).toBeVisible()
    await user.click(screen.getByRole('link', { name: 'View on map' }))
    expect(await screen.findByRole('button', { name: 'Pin Sangamon River overlook' })).toBeVisible()
    await user.click(screen.getByRole('link', { name: /Sangamon River overlook/ }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Sangamon River overlook' })).toBeVisible()
    expect(screen.getByText('Flat grass')).toBeVisible()
    expect(screen.getByText('Roadside pullout')).toBeVisible()
  })

  // Protects: a spot whose gate or lot closes records when, and the spot page tells visitors.
  // Fails when the closing time is not sent with the new spot, or the spot page drops it.
  it('records when a gated spot closes and opens, and shows it on the spot page', async () => {
    const { user } = renderApp('/add?step=1&modal=login')
    await login(user)
    await user.click(await screen.findByRole('button', { name: 'Drop a pin on the map' }))
    await next(user)
    expect(screen.queryByLabelText('Closes at')).toBeNull()
    await user.click(screen.getByRole('button', { name: /Closes at a set time/ }))
    await user.type(screen.getByLabelText('Closes at'), '22:00')
    await user.type(screen.getByLabelText(/Opens at/), '06:30')
    await next(user); await next(user)
    const summary = screen.getByText('Hours').nextElementSibling ?? screen.getByText('Hours').parentElement!
    expect(summary).toHaveTextContent('Closes at 10:00 PM · opens at 6:30 AM')
    await user.type(screen.getByLabelText('Spot name'), 'Gated overlook')
    await user.click(screen.getByRole('button', { name: 'Publish spot' }))
    await user.click(await screen.findByRole('link', { name: 'Open spot page' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Gated overlook' })).toBeVisible()
    expect(screen.getByText('Closes at 10:00 PM · opens at 6:30 AM')).toBeVisible()
    expect(screen.getByText(/^No overnight parking/)).toBeVisible()
  })

  it('continue needs the required fields, and Back keeps what was entered', async () => {
    const { user } = renderApp('/add?step=1&modal=login')
    await login(user)
    const nextBtn = await screen.findByRole('button', { name: 'Next' })
    expect(nextBtn).toBeDisabled()
    await user.type(screen.getByLabelText('Or type coordinates'), '40.36, -87.88')
    expect(nextBtn).toBeEnabled()
    await user.click(nextBtn)
    await user.type(screen.getByLabelText('Access tips'), 'Walk east.')
    await next(user)
    await next(user)
    const publish = screen.getByRole('button', { name: 'Publish spot' })
    expect(publish).toBeDisabled()
    await user.type(screen.getByLabelText('Spot name'), 'Corn field')
    expect(publish).toBeEnabled()

    await user.click(screen.getByRole('button', { name: 'Back' }))
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByLabelText('Access tips')).toHaveValue('Walk east.')
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByLabelText('Latitude')).toHaveTextContent('40.3600')
  })

  it('guest logs in first, then lands on step 1', async () => {
    const { user } = renderApp('/')
    await user.click(await screen.findByRole('button', { name: 'Add a spot' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Log in to add a new spot to the map.')).toBeVisible()
    await login(user)
    expect(await screen.findByRole('heading', { name: 'Where is the spot?' })).toBeVisible()
    expect(screen.getByText('Step 1 of 4')).toBeVisible()
  })

  it('labels the nearby catalogue fallback when the numerical atlas is unavailable', async () => {
    const { user } = renderApp('/add?step=1&modal=login')
    await login(user)
    // Forrest W. Bo Wood (Estimated Bortle 4.5) is the known Spot at 39.5514/-88.6222 in the mock data.
    await user.type(await screen.findByLabelText('Or type coordinates'), '39.552, -88.622')
    await next(user); await next(user); await next(user)
    await user.type(screen.getByLabelText('Spot name'), 'Next to Bo Wood')
    await user.click(screen.getByRole('button', { name: 'Publish spot' }))
    expect(await screen.findByText('Estimated Bortle 4.5')).toBeVisible()
    await user.click(screen.getByRole('link', { name: 'Open spot page' }))
    expect(await screen.findByText('Estimated Bortle 4.5')).toBeVisible()
    expect(screen.getByText('Estimated from the nearest catalogue spot.')).toBeVisible()
    expect(screen.getByRole('complementary', { name: 'At a glance' })).toHaveTextContent('Bortle 4.5 est.')
  })
})
