import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { asMember, renderApp } from './render'

const SPOT = '/spots/atlas%3A233496'
// A pin near Champaign, well within range of a catalogue Spot.
const PIN = {
  name: 'Back pasture', lat: 40.2, lng: -88.3, overnightParking: 'yes', cellService: 'no',
  gettingThere: null, terrain: null, horizon: null, parkingNote: null, hazards: null, viewingDirections: null,
} as const
const STARS = { accessibility: 4, darkness: 5, safety: 3, text: 'Dark.' }

async function addSpotAsMember() {
  await asMember()
  const { createSpot } = await import('../src/api')
  return createSpot(PIN)
}

/** Another Member (the mock login makes one for an unknown email) posts on the Spot, then the first Member logs back in. */
async function reviewAsSomeoneElse(spotId: string) {
  const { createReview, login, setToken } = await import('../src/api')
  setToken((await login({ email: 'other@example.com', password: 'x' })).token)
  await createReview(spotId, STARS)
  await asMember()
}

describe('Deleting', () => {
  it('deletes your own Review from the Review page', async () => {
    await asMember()
    const { createReview } = await import('../src/api')
    await createReview('atlas:233496', STARS)
    const { user } = renderApp(`${SPOT}/review`)

    await user.click(await screen.findByRole('button', { name: 'Delete your review' }))
    await user.click(screen.getByRole('button', { name: 'Delete review' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Review deleted')
    expect(await screen.findByRole('button', { name: 'Write a review' })).toBeVisible()
    expect(screen.queryByText('Dark.')).toBeNull()
  })

  it('has no delete option on a new Review', async () => {
    await asMember()
    renderApp(`${SPOT}/review`)
    expect(await screen.findByRole('button', { name: 'Post review' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Delete your review' })).toBeNull()
  })

  it('lets the Member who added a Spot delete it, after a second confirmation', async () => {
    const spot = await addSpotAsMember()
    const { user } = renderApp(`/spots/${encodeURIComponent(spot.id)}`)

    await user.click(await screen.findByRole('button', { name: 'Delete this spot' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(screen.getByRole('button', { name: 'Delete this spot' }))
    await user.click(screen.getByRole('button', { name: 'Delete spot' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Spot deleted')
    const { getSpot } = await import('../src/api')
    await expect(getSpot(spot.id, { lat: 40, lng: -88 })).rejects.toMatchObject({ status: 404 })
  })

  it('keeps a Spot once another Member has posted on it, and says why', async () => {
    const spot = await addSpotAsMember()
    await reviewAsSomeoneElse(spot.id)
    renderApp(`/spots/${encodeURIComponent(spot.id)}`)

    expect(await screen.findByText(/Other members have posted here, so this spot stays on the map/)).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Delete this spot' })).toBeNull()
  })

  it('still lets the server refuse when someone else posted only a photo', async () => {
    const spot = await addSpotAsMember()
    const { login, setToken, uploadPhoto } = await import('../src/api')
    setToken((await login({ email: 'other@example.com', password: 'x' })).token)
    await uploadPhoto(spot.id, { file: new File(['x'], 'sky.jpg', { type: 'image/jpeg' }), kind: 'night', cameraSettings: '' })
    await asMember()
    const { user } = renderApp(`/spots/${encodeURIComponent(spot.id)}`)

    await user.click(await screen.findByRole('button', { name: 'Delete this spot' }))
    await user.click(screen.getByRole('button', { name: 'Delete spot' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Other members have posted reviews, photos or field updates here')
  })

  // Protects: a Member can manage their own Review from the Spot page, without opening the edit form.
  // Fails when the Edit and Delete actions disappear from the Member's own Review, or show on someone else's.
  it('edits or deletes your own Review right on the Spot page', async () => {
    await asMember()
    const { createReview } = await import('../src/api')
    await createReview('atlas:233496', STARS)
    const { user } = renderApp(SPOT)

    const own = (await screen.findByText('Dark.')).closest('li')!
    expect(within(own).getByRole('link', { name: 'Edit your review' })).toHaveAttribute('href', `${SPOT}/review`)
    expect(screen.getAllByRole('button', { name: 'Delete your review' })).toHaveLength(1)
    await user.click(within(own).getByRole('button', { name: 'Delete your review' }))
    await user.click(within(own).getByRole('button', { name: 'Delete review' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Review deleted')
    await waitFor(() => expect(screen.queryByText('Dark.')).toBeNull())
    expect(screen.getByRole('button', { name: 'Write a review' })).toBeVisible()
  })

  it('credits a Spot to the Member who added it, and to "Former member" once they leave', async () => {
    const spot = await addSpotAsMember()
    const { deleteAccount } = await import('../src/api')
    const first = renderApp(`/spots/${encodeURIComponent(spot.id)}`)
    const about = (await screen.findByRole('heading', { name: 'About this spot' })).closest('section')!
    expect(within(about).getByText('Added by').nextElementSibling).toHaveTextContent('You')
    first.unmount()

    await deleteAccount({ password: 'demo-password' })
    const { setToken } = await import('../src/api')
    setToken(null)
    renderApp(`/spots/${encodeURIComponent(spot.id)}`)
    const after = (await screen.findByRole('heading', { name: 'About this spot' })).closest('section')!
    expect(within(after).getByText('Added by').nextElementSibling).toHaveTextContent('Former member')
  })

  it('offers no delete on catalogue Spots or on Spots other Members added', async () => {
    const spot = await addSpotAsMember()
    const { login, setToken } = await import('../src/api')
    setToken((await login({ email: 'other@example.com', password: 'x' })).token)
    const theirs = renderApp(`/spots/${encodeURIComponent(spot.id)}`)
    expect(await screen.findByRole('heading', { level: 1, name: 'Back pasture' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Delete this spot' })).toBeNull()
    theirs.unmount()

    renderApp(SPOT)
    expect(await screen.findByRole('heading', { level: 1, name: 'Forrest W. Bo Wood' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Delete this spot' })).toBeNull()
  })

  it('deletes the account after the password is entered again, keeping the Spots it added', async () => {
    const spot = await addSpotAsMember()
    const { createReview } = await import('../src/api')
    await createReview('atlas:233496', STARS)
    const { user } = renderApp(SPOT)

    // Account settings live on the profile.
    await user.click(await screen.findByRole('button', { name: 'Account menu' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Your profile' }))
    await user.click(await screen.findByRole('button', { name: 'Delete account' }))
    const dialog = await screen.findByRole('dialog')
    // It says what goes, with this Member's counts, and what stays.
    const lose = within(dialog).getByRole('list', { name: 'You will lose' })
    expect(await within(lose).findByText('1 review')).toBeVisible()
    expect(within(dialog).getByText(/The 1 spot you added stays on the map/)).toBeVisible()
    // Nothing is deleted until they tick that they understand.
    expect(within(dialog).getByRole('button', { name: 'Delete account' })).toBeDisabled()
    await user.click(within(dialog).getByRole('checkbox', { name: /I understand/ }))
    await user.type(within(dialog).getByLabelText('Password'), 'wrong-password')
    await user.click(within(dialog).getByRole('button', { name: 'Delete account' }))
    expect(await within(dialog).findByText('That password is not right.')).toBeVisible()

    await user.clear(within(dialog).getByLabelText('Password'))
    await user.type(within(dialog).getByLabelText('Password'), 'demo-password')
    await user.click(within(dialog).getByRole('button', { name: 'Delete account' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Your account was deleted')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull()) // home, not a Log in prompt
    expect(await screen.findByRole('heading', { name: /Darkest first/ })).toBeVisible()
    const { listReviews } = await import('../src/api')
    expect((await listReviews('atlas:233496')).some((r) => r.text === 'Dark.')).toBe(false)

    const { getSpot, getToken } = await import('../src/api')
    expect(getToken()).toBeNull()
    const kept = await getSpot(spot.id, { lat: 40, lng: -88 })
    expect(kept.addedBy).toBeNull()
  })
})
