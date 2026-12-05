import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { openFilters, renderApp } from './render'

const signupAs = async (user: ReturnType<typeof renderApp>['user'], who: { username: string; email: string; password: string }) => {
  await user.type(screen.getByLabelText('Username'), who.username)
  await user.type(screen.getByLabelText('Email'), who.email)
  await user.type(screen.getByLabelText('Password'), who.password)
  await user.click(screen.getByRole('button', { name: 'Agree and continue' }))
}

describe('Saving Spots', () => {
  it('asks a Guest to log in with a reason, saves after login, and keeps it after a reload', async () => {
    const first = renderApp('/')
    await first.user.click(await screen.findByRole('button', { name: 'Save Forrest W. Bo Wood' }))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Log in to save spots to your list.')).toBeVisible()
    await first.user.type(within(dialog).getByLabelText('Email'), 'sky@example.com')
    await first.user.type(within(dialog).getByLabelText('Password'), 'whatever')
    await first.user.click(within(dialog).getByRole('button', { name: 'Log in' }))
    expect(await screen.findByRole('button', { name: 'Unsave Forrest W. Bo Wood' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('dialog')).toBeNull()

    first.unmount()
    const reloaded = renderApp('/')
    expect(await screen.findByRole('button', { name: 'Unsave Forrest W. Bo Wood' })).toBeVisible()
    await openFilters(reloaded.user)
    await reloaded.user.click(screen.getByRole('button', { name: 'Saved only' }))
    expect(await screen.findByText('1 dark-sky spot')).toBeVisible()
  })

  it('saves the Spot after signup, and Saved only asks a Guest to log in', async () => {
    const { user } = renderApp('/')
    await openFilters(user)
    await user.click(await screen.findByRole('button', { name: 'Saved only' }))
    expect(within(await screen.findByRole('dialog')).getByText('Log in to see your saved spots.')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Create an account' }))
    await signupAs(user, { username: 'newstar', email: 'new@example.com', password: 'long-enough' })
    expect(await screen.findByText('0 dark-sky spots')).toBeVisible()
  })

  it('shows errors for a taken email, a taken username and a short password', async () => {
    const { user } = renderApp('/?modal=signup')
    await signupAs(user, { username: 'someone', email: 'stargazer@example.com', password: 'long-enough' })
    expect(await screen.findByText(/email.*already/i)).toBeVisible()

    await user.clear(screen.getByLabelText('Email'))
    await user.type(screen.getByLabelText('Email'), 'other@example.com')
    await user.clear(screen.getByLabelText('Username'))
    await user.type(screen.getByLabelText('Username'), 'stargazer')
    await user.click(screen.getByRole('button', { name: 'Agree and continue' }))
    expect(await screen.findByText('That username is taken.')).toBeVisible()

    await user.clear(screen.getByLabelText('Username'))
    await user.type(screen.getByLabelText('Username'), 'fresh')
    await user.clear(screen.getByLabelText('Password'))
    await user.type(screen.getByLabelText('Password'), 'short')
    await user.click(screen.getByRole('button', { name: 'Agree and continue' }))
    expect(await screen.findByText('Use at least 8 characters.')).toBeVisible()
  })

  it('logs out and resets demo data from the account menu', async () => {
    const { user } = renderApp('/')
    await user.click(await screen.findByRole('button', { name: 'Save Forrest W. Bo Wood' }))
    await user.type(screen.getByLabelText('Email'), 'sky@example.com')
    await user.type(screen.getByLabelText('Password'), 'whatever')
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Log in' }))
    await screen.findByRole('button', { name: 'Unsave Forrest W. Bo Wood' })

    await user.click(screen.getByRole('button', { name: 'Account menu' }))
    await user.click(screen.getByRole('menuitem', { name: 'Log out' }))
    expect(await screen.findByRole('button', { name: 'Save Forrest W. Bo Wood' })).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Account menu' }))
    await user.click(screen.getByRole('menuitem', { name: 'Reset demo data' }))
    // Only the one-time welcome flag (set by tests/setup.ts) survives: resetting demo data shouldn't greet you again.
    expect(Object.keys(localStorage)).toEqual(['sw.welcomed'])
  })

  it('asks a Guest to log in before writing a review', async () => {
    const { user } = renderApp('/spots/nps-lot%3A5611A731-AD8A-49D5-8354-B81EC90E364B')
    await user.click(await screen.findByRole('button', { name: 'Write a review' }))
    expect(within(await screen.findByRole('dialog')).getByText('Log in to write a review and upload photos.')).toBeVisible()
  })
})
