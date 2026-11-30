import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp, viewport } from './render'

const theme = () => document.documentElement.dataset.theme

describe('Theme', () => {
  it('follows the operating system first', () => {
    viewport({ mobile: false, dark: true })
    renderApp('/')
    expect(theme()).toBe('dark')
  })

  it('switches with the toggle and the choice persists after a reload', async () => {
    const first = renderApp('/')
    expect(theme()).toBe('light')
    await first.user.click(screen.getByRole('button', { name: 'Switch to dark theme' }))
    expect(theme()).toBe('dark')
    first.unmount()
    renderApp('/')
    expect(theme()).toBe('dark')
  })

  it('?theme=dark forces dark over the stored choice', () => {
    localStorage.setItem('sw.theme', 'light')
    renderApp('/?theme=dark')
    expect(theme()).toBe('dark')
  })
})
