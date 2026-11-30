import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { asMember, logInInModal, renderApp } from './render'

const SPOT = '/spots/atlas%3A233496'

describe('Field updates', () => {
  it('posts a Field update that tops the Spot\'s list as "You · just now", and survives a reload', async () => {
    await asMember()
    const first = renderApp(`${SPOT}?modal=update`)
    const dialog = await screen.findByRole('dialog', { name: 'Post a field update' })
    await first.user.click(within(dialog).getByRole('button', { name: 'New lighting' }))
    await first.user.type(within(dialog).getByLabelText('Describe it'), 'New floodlight on the barn')
    await first.user.click(within(dialog).getByRole('button', { name: 'Post update' }))

    const updates = (await screen.findByRole('heading', { name: 'Field status' })).closest('section')!
    const top = (await within(updates).findAllByRole('listitem'))[0]
    expect(top).toHaveTextContent('New lighting')
    expect(top).toHaveTextContent('New floodlight on the barn')
    expect(top).toHaveTextContent('You · just now')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    first.unmount()
    renderApp(SPOT)
    expect(await screen.findByText('New floodlight on the barn', { selector: '.update span' })).toBeVisible()
  })

  it('stops the text at 280 characters and asks for a kind', async () => {
    await asMember()
    const { user } = renderApp(`${SPOT}?modal=update`)
    await user.type(await screen.findByLabelText('Describe it'), 'x'.repeat(300))
    expect(screen.getByText('280 / 280')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Post update' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Pick what changed')
  })

  it('has a Guest log in first, then lands on the Field update form', async () => {
    const { user } = renderApp(SPOT)
    await user.click(await screen.findByRole('button', { name: 'Post a field update' }))
    expect(within(await screen.findByRole('dialog')).getByText('Log in to post a field update.')).toBeVisible()
    await logInInModal(user)
    expect(await screen.findByRole('dialog', { name: 'Post a field update' })).toBeVisible()
    expect(screen.getByLabelText('Describe it')).toBeVisible()
  })

  it('asks a Guest who opens the update URL directly to log in first, then shows the form', async () => {
    const { user } = renderApp(`${SPOT}?modal=update`)
    expect(await screen.findByRole('dialog', { name: 'Log in or sign up' })).toBeVisible()
    expect(screen.queryByLabelText('Describe it')).toBeNull()
    await logInInModal(user)
    expect(await screen.findByLabelText('Describe it')).toBeVisible()
  })
})
