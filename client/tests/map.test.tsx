import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ThemeProvider } from '../src/state/theme'

// The one test that runs the real Leaflet map (everywhere else it is a stub).
describe('Map', () => {
  it('opens with the light pollution layer and its legend on, and switches them off', async () => {
    const { default: SpotMap } = await vi.importActual<typeof import('../src/components/SpotMap')>('../src/components/SpotMap')
    const user = userEvent.setup()
    render(
      <MemoryRouter><ThemeProvider><SpotMap spots={[]} center={[40, -89]} /></ThemeProvider></MemoryRouter>,
    )
    const toggle = screen.getByRole('button', { name: 'Light pollution' })
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Modeled skyglow')).toBeVisible()
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByText('Modeled skyglow')).toBeNull()
  })
})
