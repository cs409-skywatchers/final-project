import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { asMember, renderApp } from './render'

const PIN = {
  name: 'Back pasture', lat: 40.2, lng: -88.3, overnightParking: 'yes', cellService: 'no',
  gettingThere: null, terrain: null, horizon: null, parkingNote: null, hazards: null, viewingDirections: null,
} as const
const STARS = { accessibility: 4, darkness: 5, safety: 3, text: 'Very dark.' }

const panel = () => screen.findByRole('tabpanel')
const openTab = async (user: ReturnType<typeof renderApp>['user'], name: RegExp) => {
  await user.click(await screen.findByRole('tab', { name }))
  return panel()
}

describe('Profile', () => {
  it('asks a guest to log in', async () => {
    renderApp('/profile')
    expect(await screen.findByRole('heading', { name: 'Log in to see your profile' })).toBeVisible()
  })

  // Protects: the profile is where a Member sees everything they have, one tab each, with counts.
  it('shows saved spots, reviews, photos, field updates and added spots, each in a tab with a count', async () => {
    await asMember()
    const { createSpot, createReview, createFieldUpdate, getSpot, saveSpot, uploadPhoto } = await import('../src/api')
    await createSpot(PIN)
    const catalogue = await getSpot('atlas:233496', { lat: 40, lng: -88 })
    await createReview('atlas:233496', STARS)
    await createFieldUpdate('atlas:233496', { kind: 'gate_closure', text: 'Gate locked after 10pm.' })
    await uploadPhoto('atlas:233496', { file: new File(['x'], 'sky.jpg', { type: 'image/jpeg' }), kind: 'night', cameraSettings: '', caption: 'Milky Way core' })
    await saveSpot('atlas:233496')
    const { user } = renderApp('/profile')

    expect(await screen.findByRole('heading', { level: 1, name: 'stargazer' })).toBeVisible()
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Saved 1' })).toBeVisible())
    expect(await within(await panel()).findByText(catalogue.name)).toBeVisible() // Saved is the first tab
    for (const name of ['Reviews 1', 'Photos 1', 'Field updates 1', 'Spots added 1']) expect(screen.getByRole('tab', { name })).toBeVisible()

    expect(within(await openTab(user, /^Reviews/)).getByText('Very dark.')).toBeVisible()
    expect(within(await openTab(user, /^Photos/)).getByText('Milky Way core')).toBeVisible()
    expect(within(await openTab(user, /^Field updates/)).getByText('Gate locked after 10pm.')).toBeVisible()
    expect(within(await openTab(user, /^Spots added/)).getByText('Back pasture')).toBeVisible()
  })

  it('says what is empty', async () => {
    await asMember()
    const { user } = renderApp('/profile')
    expect(await within(await panel()).findByText(/No saved spots yet/)).toBeVisible()
    expect(within(await openTab(user, /^Reviews/)).getByText("You haven't reviewed a spot yet.")).toBeVisible()
    expect(within(await openTab(user, /^Spots added/)).getByText(/You haven't added a spot yet/)).toBeVisible()
  })

  it('deletes a review, a field update and a spot from the page', async () => {
    await asMember()
    const { createSpot, createReview, createFieldUpdate } = await import('../src/api')
    await createSpot(PIN)
    await createReview('atlas:233496', STARS)
    await createFieldUpdate('atlas:233496', { kind: 'gate_closure', text: 'Gate locked after 10pm.' })
    const { user } = renderApp('/profile')

    let p = await openTab(user, /^Reviews/)
    await user.click(await within(p).findByRole('button', { name: 'Delete' }))
    await user.click(within(p).getByRole('button', { name: 'Delete review' }))
    expect(await within(p).findByText("You haven't reviewed a spot yet.")).toBeVisible()

    p = await openTab(user, /^Field updates/)
    await user.click(within(p).getByRole('button', { name: 'Delete' }))
    await user.click(within(p).getByRole('button', { name: 'Delete update' }))
    expect(await within(p).findByText("You haven't posted a field update yet.")).toBeVisible()

    p = await openTab(user, /^Spots added/)
    await user.click(within(p).getByRole('button', { name: 'Delete' }))
    await user.click(within(p).getByRole('button', { name: 'Delete spot' }))
    expect(await within(p).findByText(/You haven't added a spot yet/)).toBeVisible()
  })

  // Protects: the account menu stays short; account settings are on the profile.
  it('keeps log out and delete account on the profile, not in the menu', async () => {
    await asMember()
    const { user } = renderApp('/')
    await user.click(await screen.findByRole('button', { name: 'Account menu' }))
    expect(screen.queryByRole('menuitem', { name: 'Delete account' })).toBeNull()
    expect(screen.queryByRole('menuitem', { name: 'Saved spots' })).toBeNull()
    await user.click(screen.getByRole('menuitem', { name: 'Your profile' }))

    const account = await screen.findByRole('region', { name: 'Account' })
    await user.click(within(account).getByRole('button', { name: 'Delete account' }))
    expect(within(await screen.findByRole('dialog')).getByLabelText('Password')).toBeVisible()
  })

  it('logging out on the profile goes home without a log in prompt', async () => {
    await asMember()
    const { user } = renderApp('/profile')
    await user.click(within(await screen.findByRole('region', { name: 'Account' })).getByRole('button', { name: 'Log out' }))
    expect(await screen.findByRole('heading', { name: /Darkest first/ })).toBeVisible()
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
