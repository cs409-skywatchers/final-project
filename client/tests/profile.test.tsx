import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { asMember, renderApp } from './render'

const PIN = {
    name: 'Back pasture', lat: 40.2, lng: -88.3, overnightParking: 'yes', cellService: 'no',
    gettingThere: null, terrain: null, horizon: null, parkingNote: null, hazards: null, viewingDirections: null,
} as const
const STARS = { accessibility: 4, darkness: 5, safety: 3, text: 'Very dark.' }

describe('Profile', () => {
    it('asks a guest to log in', async () => {
        renderApp('/profile')
        expect(await screen.findByRole('heading', { name: 'Log in to see your profile' })).toBeVisible()
    })

    it('lists the Spots and Reviews the Member posted', async () => {
        await asMember()
        const { createSpot, createReview, getSpot } = await import('../src/api')
        await createSpot(PIN)
        const catalogue = await getSpot('atlas:233496', { lat: 40, lng: -88 })
        await createReview('atlas:233496', STARS)
        renderApp('/profile')

        const spots = await screen.findByRole('region', { name: 'Spots you added' })
        expect(await within(spots).findByText('Back pasture')).toBeVisible()
        const reviews = screen.getByRole('region', { name: 'Your reviews' })
        expect(await within(reviews).findByText(catalogue.name)).toBeVisible()
        expect(within(reviews).getByText('Very dark.')).toBeVisible()
    })

    it('shows what is empty', async () => {
        await asMember()
        renderApp('/profile')
        expect(await screen.findByText("You haven't added a spot yet.", { exact: false })).toBeVisible()
        expect(screen.getByText("You haven't reviewed a spot yet.")).toBeVisible()
    })

    it('deletes a Review and a Spot from the page', async () => {
        await asMember()
        const { createSpot, createReview } = await import('../src/api')
        await createSpot(PIN)
        await createReview('atlas:233496', STARS)
        const { user } = renderApp('/profile')

        const reviews = await screen.findByRole('region', { name: 'Your reviews' })
        await user.click(await within(reviews).findByRole('button', { name: 'Delete' }))
        await user.click(within(reviews).getByRole('button', { name: 'Delete review' }))
        expect(await within(reviews).findByText("You haven't reviewed a spot yet.")).toBeVisible()

        const spots = screen.getByRole('region', { name: 'Spots you added' })
        await user.click(within(spots).getByRole('button', { name: 'Delete' }))
        await user.click(within(spots).getByRole('button', { name: 'Delete spot' }))
        expect(await within(spots).findByText("You haven't added a spot yet.", { exact: false })).toBeVisible()
    })

    it('opens the delete account dialog', async () => {
        await asMember()
        const { user } = renderApp('/profile')
        await user.click(await screen.findByRole('button', { name: 'Delete account' }))
        const dialog = await screen.findByRole('dialog')
        expect(within(dialog).getByLabelText('Password')).toBeVisible()
    })
})