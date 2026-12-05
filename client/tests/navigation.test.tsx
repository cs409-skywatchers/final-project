import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { asMember, renderApp } from './render'

// The session (which closes every dialog) is made once, on the page the app opened on. These start on the map and move
// to another page inside the app, so a dialog closed there must keep the person on that page.
describe('Staying on the page', () => {
  // Protects: saving a dialog on the profile keeps you on the profile. Failed when closing a dialog went back to the map.
  it('changing the username on the profile stays on the profile', async () => {
    await asMember()
    const { user } = renderApp('/')
    await screen.findByText('11 dark-sky spots')
    await user.click(screen.getByRole('button', { name: 'Account menu' }))
    await user.click(screen.getByRole('menuitem', { name: 'Your profile' }))
    await user.click(within(await screen.findByRole('region', { name: 'Account' })).getByRole('button', { name: 'Change username' }))
    const dialog = await screen.findByRole('dialog', { name: 'Change username' })
    await user.clear(within(dialog).getByLabelText('Username'))
    await user.type(within(dialog).getByLabelText('Username'), 'milkyway')
    await user.click(within(dialog).getByRole('button', { name: 'Save username' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByRole('heading', { level: 1, name: 'milkyway' })).toBeVisible()
    expect(screen.queryByText('11 dark-sky spots')).toBeNull()
  })

  // Protects: posting a field update on a spot reached from the map keeps you on that spot.
  it('posting a field update on a spot opened from the map stays on the spot', async () => {
    await asMember()
    const { user } = renderApp('/')
    const first = (await screen.findAllByRole('link', { name: /mi away/ }))[0]
    await user.click(first)
    const title = await screen.findByRole('heading', { level: 1 })
    await user.click((await screen.findAllByRole('button', { name: /^Post (an|a field) update$/ }))[0])
    const dialog = await screen.findByRole('dialog', { name: 'Post a field update' })
    await user.click(within(dialog).getByRole('button', { name: 'Other' }))
    await user.type(within(dialog).getByLabelText('Describe it'), 'Gate open tonight.')
    await user.click(within(dialog).getByRole('button', { name: 'Post update' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByRole('heading', { level: 1, name: title.textContent! })).toBeVisible()
    expect(screen.queryByText('11 dark-sky spots')).toBeNull()
  })

  // Protects: closing the welcome tour, opened from the menu on a spot page, keeps you on the spot.
  it('closing a dialog with Escape on a spot opened from the map stays on the spot', async () => {
    const { user } = renderApp('/')
    await user.click((await screen.findAllByRole('link', { name: /mi away/ }))[0])
    const title = await screen.findByRole('heading', { level: 1 })
    await user.click(screen.getByRole('button', { name: 'Account menu' }))
    await user.click(screen.getByRole('menuitem', { name: 'How SkyWindow works' }))
    await screen.findByRole('dialog', { name: 'Welcome' })
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByRole('heading', { level: 1, name: title.textContent! })).toBeVisible()
  })
})
