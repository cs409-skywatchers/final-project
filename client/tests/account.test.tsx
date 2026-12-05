import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { asMember, renderApp } from './render'

const account = () => screen.findByRole('region', { name: 'Account' })

describe('Editing the account', () => {
  // Protects: a Member renames themselves from the profile and the new name shows at once, on past posts too.
  it('changes the username, and says when it is taken or too short', async () => {
    const { signup, createReview, listReviews } = await import('../src/api')
    await signup({ username: 'nightowl', email: 'owl@example.com', password: 'owl-password' }) // someone else
    await asMember()
    await createReview('atlas:233496', { accessibility: 4, darkness: 5, safety: 3, text: 'Dark.' })
    const { user } = renderApp('/profile')

    await user.click(within(await account()).getByRole('button', { name: 'Change username' }))
    const dialog = await screen.findByRole('dialog', { name: 'Change username' })
    const box = within(dialog).getByLabelText('Username')
    expect(box).toHaveValue('stargazer')

    await user.clear(box); await user.type(box, 'ab')
    await user.click(within(dialog).getByRole('button', { name: 'Save username' }))
    expect(await within(dialog).findByText('Use 3 to 30 characters.')).toBeVisible()

    await user.clear(box); await user.type(box, 'NightOwl')
    await user.click(within(dialog).getByRole('button', { name: 'Save username' }))
    expect(await within(dialog).findByText('That username is taken.')).toBeVisible()

    await user.clear(box); await user.type(box, 'milkyway')
    await user.click(within(dialog).getByRole('button', { name: 'Save username' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByRole('heading', { level: 1, name: 'milkyway' })).toBeVisible()
    expect(screen.getByRole('status')).toHaveTextContent('Username changed')
    expect((await listReviews('atlas:233496')).find((r) => r.text === 'Dark.')?.author.username).toBe('milkyway')
    await user.click(within(await account()).getByRole('button', { name: 'Change username' }))
    expect(within(await screen.findByRole('dialog', { name: 'Change username' })).getByLabelText('Username')).toHaveValue('milkyway')
  })

  // Protects: the password changes only with the current password, and the new one must be typed the same twice.
  it('changes the password only after the current one, and the new one twice', async () => {
    await asMember()
    const { user } = renderApp('/profile')
    await user.click(within(await account()).getByRole('button', { name: 'Change password' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Change password' }))
    const submit = () => user.click(dialog.getByRole('button', { name: 'Change password' }))
    const fill = async (current: string, next: string, again: string) => {
      for (const [label, value] of [['Current password', current], ['New password', next], ['Confirm new password', again]]) {
        const box = dialog.getByLabelText(label)
        await user.clear(box)
        if (value) await user.type(box, value)
      }
    }

    await submit()
    expect(dialog.getByText('Enter your current password.')).toBeVisible()
    expect(dialog.getByText('Use at least 8 characters.')).toBeVisible()

    await fill('demo-password', 'new-password-1', 'new-password-2')
    await submit()
    expect(dialog.getByText("The passwords don't match.")).toBeVisible()

    await fill('demo-password', 'demo-password', 'demo-password')
    await submit()
    expect(dialog.getByText('Pick a password different from your current one.')).toBeVisible()

    await fill('not-my-password', 'new-password-1', 'new-password-1')
    await submit()
    expect(await dialog.findByText('That password is not right.')).toBeVisible()

    await fill('demo-password', 'new-password-1', 'new-password-1')
    await submit()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByRole('status')).toHaveTextContent('Password changed')

    // The old password no longer confirms anything; the new one does.
    const { deleteAccount } = await import('../src/api')
    await expect(deleteAccount({ password: 'demo-password' })).rejects.toThrow()
    await expect(deleteAccount({ password: 'new-password-1' })).resolves.toBeUndefined()
  })
})
