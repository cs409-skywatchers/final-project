import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { useState } from 'react'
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
    const layers = screen.getByRole('combobox', { name: 'Light pollution layer' })
    await user.selectOptions(layers, 'bortle')
    expect(screen.getByLabelText('Estimated Bortle classes')).toHaveTextContent('4.5')
    expect(document.querySelectorAll('img.leaflet-image-layer')).toHaveLength(3)
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByText('Modeled skyglow')).toBeNull()
  })

  it('keeps the clicked pin selected and its popup open', async () => {
    const { default: SpotMap } = await vi.importActual<typeof import('../src/components/SpotMap')>('../src/components/SpotMap')
    const spot = {
      id: 'a', name: 'Test Spot', lat: 40, lng: -89, state: 'IL', kind: 'campground', estimatedBortle: 3, overnightParking: 'yes',
      cellService: 'yes', free: true, distanceMi: 5, rating: { average: 4.5, count: 3 },
    } as const
    const Harness = () => {
      const [id, setId] = useState<string | null>(null)
      return <SpotMap spots={[spot]} center={[40, -89]} zoom={10} selectedId={id} onSelect={setId} />
    }
    // jsdom lays nothing out; give the map a size so the cluster group puts the pin in view.
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600)
    const user = userEvent.setup()
    const { container } = render(<MemoryRouter><ThemeProvider><Harness /></ThemeProvider></MemoryRouter>)
    await user.click(await waitFor(() => {
      const pin = container.querySelector('.pin'); if (!pin) throw new Error('no pin'); return pin
    }))
    expect(await screen.findByText('Test Spot')).toBeVisible()
    await new Promise((r) => setTimeout(r, 50))
    expect(container.querySelector('.pin')).toHaveClass('is-selected')
  })
})
