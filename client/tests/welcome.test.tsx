import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderApp } from './render'

describe('Welcome', () => {
  beforeEach(() => localStorage.removeItem('sw.welcomed'))

  // Protects: a first-time visitor steps through the overview once. Fails when it stops showing, a step goes missing, or it shows again.
  it('steps through once, on the first visit', async () => {
    const { user, unmount } = renderApp('/')
    const dialog = within(await screen.findByRole('dialog', { name: 'Welcome' }))
    expect(dialog.getByRole('heading', { name: 'Welcome to SkyWindow' })).toBeVisible()
    expect(dialog.getByRole('list', { name: 'Step 1 of 5' })).toBeInTheDocument()
    expect(dialog.queryByRole('button', { name: 'Start exploring' })).toBeNull()
    for (const title of ['Find dark skies near you', 'Narrow it down', 'Check a spot before you go', 'Share what you find']) {
      await user.click(dialog.getByRole('button', { name: 'Next' }))
      expect(dialog.getByRole('heading', { name: title })).toBeVisible()
    }
    expect(dialog.getByRole('list', { name: 'Step 5 of 5' })).toBeInTheDocument()
    expect(dialog.queryByRole('button', { name: 'Next' })).toBeNull()
    await user.click(dialog.getByRole('button', { name: 'Back' }))
    expect(dialog.getByRole('heading', { name: 'Check a spot before you go' })).toBeVisible()
    await user.click(dialog.getByRole('button', { name: 'Next' }))
    await user.click(dialog.getByRole('button', { name: 'Start exploring' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    unmount()
    renderApp('/')
    await screen.findByText('11 dark-sky spots')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  // Protects: Skip, Escape or the close button also count as seen.
  it.each(['Skip', 'Escape'])('closing it with %s counts as seen', async (how) => {
    const { user, unmount } = renderApp('/')
    const dialog = await screen.findByRole('dialog', { name: 'Welcome' })
    if (how === 'Skip') await user.click(within(dialog).getByRole('button', { name: 'Skip' }))
    else await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    unmount()
    renderApp('/')
    await screen.findByText('11 dark-sky spots')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  // Protects: the overview can be found again later from the account menu.
  it('opens again from the account menu', async () => {
    localStorage.setItem('sw.welcomed', '1')
    const { user } = renderApp('/')
    await screen.findByText('11 dark-sky spots')
    await user.click(screen.getByRole('button', { name: 'Account menu' }))
    await user.click(screen.getByRole('menuitem', { name: 'How SkyWindow works' }))
    const dialog = await screen.findByRole('dialog', { name: 'Welcome' })
    await user.click(within(dialog).getByRole('button', { name: 'Skip' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
