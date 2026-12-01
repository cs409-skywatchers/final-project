import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { asMember, logInInModal, renderApp } from './render'

const SPOT = '/spots/atlas%3A233496'
const rate = (user: ReturnType<typeof renderApp>['user'], label: string, n: number) =>
  user.click(screen.getByRole('button', { name: `${label} ${n} star${n > 1 ? 's' : ''}` }))

describe('Reviews', () => {
  it('requires all three ratings, then posts a Review with a Night photo that shows first, moves the bars and survives a reload', async () => {
    await asMember()
    const first = renderApp(`${SPOT}/review`)
    await first.user.type(await screen.findByLabelText('Your review'), 'Clear and dark.')
    await rate(first.user, 'Accessibility', 4)
    await rate(first.user, 'Darkness', 1)
    await first.user.click(screen.getByRole('button', { name: 'Post review' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Rate accessibility, darkness and safety')

    await rate(first.user, 'Safety', 5)
    await first.user.upload(screen.getByLabelText('Choose night photos'), new File(['sky'], 'sky.png', { type: 'image/png' }))
    await first.user.type(screen.getByLabelText('Camera model'), 'Sony A7 III')
    await first.user.type(screen.getByLabelText('ISO'), '3200')
    await first.user.click(screen.getByRole('button', { name: 'Post review' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Forrest W. Bo Wood' })).toBeVisible()
    const reviews = (await screen.findAllByRole('listitem')).filter((li) => li.classList.contains('review'))
    expect(reviews[0]).toHaveTextContent('Clear and dark.')
    expect(reviews[0]).toHaveTextContent('Sony A7 III · ISO 3200')
    expect(screen.getByRole('img', { name: 'Darkness 4.8 out of 5' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Edit your review' })).toBeVisible()

    first.unmount()
    const reloaded = renderApp(SPOT)
    expect(await screen.findByText('Clear and dark.')).toBeVisible()
    expect(screen.getByRole('img', { name: 'Darkness 4.8 out of 5' })).toBeVisible()
    reloaded.unmount()
    renderApp(`${SPOT}/photos`)
    expect(await screen.findByText('Sony A7 III · ISO 3200')).toBeVisible()
  })

  it('opens "Edit your review" filled in and saves the changes, text left empty', async () => {
    await asMember()
    const first = renderApp(`${SPOT}/review`)
    await screen.findByLabelText('Your review')
    await rate(first.user, 'Accessibility', 3)
    await rate(first.user, 'Darkness', 3)
    await rate(first.user, 'Safety', 3)
    await first.user.click(screen.getByRole('button', { name: 'Post review' }))
    await first.user.click(await screen.findByRole('button', { name: 'Edit your review' }))

    expect(await screen.findByRole('heading', { name: 'Edit your review' })).toBeVisible()
    expect(screen.getAllByText('3 of 5')).toHaveLength(3)
    await first.user.type(screen.getByLabelText('Your review'), 'Better on a second visit.')
    await rate(first.user, 'Safety', 5)
    await first.user.click(screen.getByRole('button', { name: 'Save changes' }))

    const mine = (await screen.findAllByRole('listitem')).filter((li) => li.classList.contains('review'))[0]
    expect(mine).toHaveTextContent('Better on a second visit.')
    expect(screen.getAllByRole('listitem').filter((li) => li.classList.contains('review')).filter((li) => li.textContent?.includes('You'))).toHaveLength(1)
  })

  it('has a Guest log in first, then lands on the Review form', async () => {
    const { user } = renderApp(SPOT)
    await user.click(await screen.findByRole('button', { name: 'Write a review' }))
    expect(within(await screen.findByRole('dialog')).getByText('Log in to write a review and upload photos.')).toBeVisible()
    await logInInModal(user)
    expect(await screen.findByRole('heading', { name: 'Review Forrest W. Bo Wood' })).toBeVisible()
  })
})
