import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseExif } from '../src/lib/exif'
import { asMember, renderApp } from './render'

const SPOT = '/spots/atlas%3A233496'
const searchBox = () => screen.getByRole('combobox', { name: /Search a town/ })

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

/** jsdom has no object URLs; photos need one to show up in the viewer. */
const withObjectUrls = () => { let n = 0; URL.createObjectURL = vi.fn(() => `blob:test/${n++}`); URL.revokeObjectURL = vi.fn() }

describe('Search by spot name', () => {
  // Protects: the search bar finds spots by name or park, not only towns.
  // Fails when typing a spot's name lists nothing, or picking a match does not open its page.
  it('lists spots whose name or park matches, and opens one by click or keyboard', async () => {
    const { user } = renderApp('/')
    await screen.findAllByText(/ mi away/)
    await user.type(searchBox(), 'steel creek')
    const list = await screen.findByRole('listbox', { name: 'Spots' })
    // Several catalogue sites share the name; the nearest comes first.
    await user.click(within(list).getAllByRole('option', { name: /^Steel Creek Campground/ })[0])
    expect(await screen.findByRole('heading', { level: 1, name: 'Steel Creek Campground' })).toBeVisible()
  })

  it('matches a park name and picks with the arrow keys', async () => {
    const { user } = renderApp('/')
    await screen.findAllByText(/ mi away/)
    await user.type(searchBox(), 'buffalo national')
    const [option] = await screen.findAllByRole('option', { name: /Buffalo National River/ })
    await user.keyboard('{ArrowDown}')
    expect(option).toHaveAttribute('aria-selected', 'true')
    const name = option.querySelector('b')!.textContent!
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('heading', { level: 1, name })).toBeVisible()
  })
})

describe('Editing what you posted', () => {
  // Protects: a Member can fix or remove their own Field update; others' updates have no such controls.
  it('edits and deletes your own field update', async () => {
    await asMember()
    const { createFieldUpdate } = await import('../src/api')
    await createFieldUpdate('atlas:233496', { kind: 'gate_closure', text: 'Gate locked at 9pm.' })
    const { user } = renderApp(SPOT)
    // The update also shows as the latest status in the side box; the list item is the one with controls.
    const update = (text: string) => waitFor(() => {
      const li = screen.getAllByText(text).map((el) => el.closest('li.update')).find(Boolean)
      if (!li) throw new Error(`no field update says ${text}`)
      return li as HTMLElement
    })
    const item = await update('Gate locked at 9pm.')
    expect(screen.getAllByRole('button', { name: 'Edit update' })).toHaveLength(1)

    await user.click(within(item).getByRole('button', { name: 'Edit update' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit your field update' })
    const box = within(dialog).getByLabelText('Describe it')
    expect(box).toHaveValue('Gate locked at 9pm.')
    await user.clear(box)
    await user.type(box, 'Gate locked at 10pm now.')
    await user.click(within(dialog).getByRole('button', { name: 'Save update' }))

    const edited = await update('Gate locked at 10pm now.')
    expect(within(edited).getByText(/edited/)).toBeVisible()
    await user.click(within(edited).getByRole('button', { name: 'Delete update' }))
    await user.click(within(edited).getByRole('button', { name: 'Delete update' }))
    await waitFor(() => expect(screen.queryAllByText('Gate locked at 10pm now.')).toHaveLength(0))
  })

  // Protects: a photo's caption shows with it, and its poster can change the details or delete it from the viewer.
  it('captions your photo, and edits or deletes it from the photo viewer', async () => {
    withObjectUrls()
    await asMember()
    const { uploadPhoto } = await import('../src/api')
    await uploadPhoto('atlas:233496', { file: new File(['x'], 'gate.jpg', { type: 'image/jpeg' }), kind: 'daytime', cameraSettings: '', caption: 'The gate at dusk', takenAt: '2026-08-14T19:40:00' })
    const { user } = renderApp(SPOT)
    await screen.findByRole('heading', { level: 1, name: 'Forrest W. Bo Wood' })
    await user.click(screen.getByRole('button', { name: /^Show all \d+ photos$/ }))
    const viewer = screen.getByRole('dialog', { name: 'Photos of Forrest W. Bo Wood' })
    await user.click(within(viewer).getByRole('button', { name: /^Photo \d+: The gate at dusk$/ }))
    expect(within(viewer).getByText(/taken August 2026/)).toBeVisible()

    await user.click(within(viewer).getByRole('button', { name: 'Edit photo details' }))
    const caption = within(viewer).getByLabelText('Caption')
    await user.clear(caption)
    await user.type(caption, 'Gravel lot by the gate')
    await user.keyboard('{ArrowLeft}') // typing keys stay in the field
    await user.click(within(viewer).getByRole('button', { name: 'Save photo' }))
    expect(await within(screen.getByRole('dialog')).findByRole('img', { name: 'Gravel lot by the gate' })).toBeVisible()

    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete photo' }))
    await user.click(within(screen.getByRole('group', { name: 'Delete photo' })).getByRole('button', { name: 'Delete photo' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: /Gravel lot by the gate/ })).toBeNull())
  })

  it('shows Edit and Delete on your own photos in the grid, not on others\'', async () => {
    withObjectUrls()
    await asMember()
    const { uploadPhoto } = await import('../src/api')
    await uploadPhoto('atlas:233496', { file: new File(['x'], 'sky.jpg', { type: 'image/jpeg' }), kind: 'night', cameraSettings: 'f/2 · ISO 800', caption: 'Core rising', lens: 'Sigma 14mm' })
    renderApp(`${SPOT}/photos`)
    const mine = (await screen.findByText('Core rising')).closest('li')!
    expect(within(mine).getByText('f/2 · ISO 800 · Sigma 14mm')).toBeVisible()
    expect(within(mine).getByRole('button', { name: 'Edit photo details' })).toBeVisible()
    expect(screen.getAllByRole('button', { name: 'Edit photo details' })).toHaveLength(1)
  })

  // Protects: the night of a visit is recorded and shown on the Review.
  it('records when you went, and shows it on your review', async () => {
    await asMember()
    const { user } = renderApp(`${SPOT}/review`)
    for (const axis of ['Accessibility', 'Darkness', 'Safety']) await user.click(await screen.findByRole('button', { name: `${axis} 4 stars` }))
    await user.type(screen.getByLabelText(/When did you go/), '2026-08-14')
    await user.click(screen.getByRole('button', { name: 'Post review' }))
    expect(await screen.findByText(/Visited August 14, 2026/)).toBeVisible()
  })

  it('reads the lens and the capture time from a photo', () => {
    // A little-endian TIFF: IFD0 with only the Exif pointer; the Exif IFD with DateTimeOriginal and LensModel.
    const date = '2026:08:14 23:40:05\0', lens = 'FE 20mm F1.8 G\0'
    const b: number[] = []
    const u16 = (n: number) => b.push(n & 255, n >> 8)
    const u32 = (n: number) => { u16(n & 0xffff); u16(n >>> 16) }
    const exifAt = 8 + 2 + 12 + 4, dataAt = exifAt + 2 + 2 * 12 + 4
    b.push(0x49, 0x49); u16(42); u32(8)
    u16(1); u16(0x8769); u16(4); u32(1); u32(exifAt); u32(0)
    u16(2)
    u16(0x9003); u16(2); u32(date.length); u32(dataAt)
    u16(0xa434); u16(2); u32(lens.length); u32(dataAt + date.length)
    u32(0)
    for (const c of date + lens) b.push(c.charCodeAt(0))
    const app1 = [0x45, 0x78, 0x69, 0x66, 0, 0, ...b]
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, (app1.length + 2) >> 8, (app1.length + 2) & 255, ...app1, 0xff, 0xd9])
    expect(parseExif(jpeg.buffer)).toEqual({ lensModel: 'FE 20mm F1.8 G', takenAt: '2026-08-14T23:40:05' })
  })
})

describe('Editing a spot you added', () => {
  const PIN = { name: 'Back pasture', lat: 40.2, lng: -88.3, overnightParking: 'no', cellService: 'unknown', parkingNote: 'Closes at a set time', accessHours: 'Closes at 10:00 PM' } as const

  // Protects: the Member who added a Spot can change its details later; nobody else can.
  it('changes the name, description, parking and hazards, keeping what was not touched', async () => {
    await asMember()
    const { createSpot } = await import('../src/api')
    const spot = await createSpot(PIN)
    const { user } = renderApp(`/spots/${encodeURIComponent(spot.id)}`)
    await user.click(await screen.findByRole('link', { name: 'Edit spot details' }))

    expect(await screen.findByRole('heading', { name: 'Edit Back pasture' })).toBeVisible()
    expect(screen.getByLabelText('Closes at')).toHaveValue('22:00')
    await user.clear(screen.getByLabelText('Spot name'))
    await user.type(screen.getByLabelText('Spot name'), 'North pasture')
    await user.type(screen.getByLabelText('About this spot'), 'Wide open field, south view.')
    await user.type(screen.getByLabelText(/How many cars fit/), '6')
    await user.type(screen.getByLabelText(/Opens at/), '06:30')
    await user.click(screen.getByRole('button', { name: 'Wildlife' }))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'North pasture' })).toBeVisible()
    const about = screen.getByRole('heading', { name: 'About this spot' }).closest('section')!
    expect(within(about).getByText('Wide open field, south view.')).toBeVisible()
    expect(within(about).getByText('6 spaces')).toBeVisible()
    expect(screen.getAllByText(/Closes at 10:00 PM · opens at 6:30 AM/).length).toBeGreaterThan(0)
    expect(screen.getByText('Wildlife')).toBeVisible()
  })

  it('tells anyone else that only the member who added it can edit it', async () => {
    await asMember()
    renderApp(`${SPOT}/edit`)
    expect(await screen.findByRole('heading', { name: 'Only the member who added this spot can edit it' })).toBeVisible()
  })

  // Protects: the daytime photos chosen while adding a Spot are posted with it, captions and all.
  it('posts the daytime photos chosen while adding a spot', async () => {
    withObjectUrls()
    await asMember()
    const { user } = renderApp('/add?step=4')
    await user.type(await screen.findByLabelText('Spot name'), 'Photo pasture')
    await user.upload(screen.getByLabelText('Daytime photos'), new File(['x'], 'the-gate.jpg', { type: 'image/jpeg' }))
    // Step 4 needs a pin; go back to step 1 to drop one by coordinates.
    await user.click(screen.getByRole('button', { name: 'Back' }))
    await user.click(screen.getByRole('button', { name: 'Back' }))
    await user.click(screen.getByRole('button', { name: 'Back' }))
    await user.type(screen.getByLabelText('Or type coordinates'), '40.2, -88.3')
    for (let i = 0; i < 3; i++) await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Publish spot' }))
    expect(await screen.findByText('1 daytime photo')).toBeVisible()

    const { listPhotos, listSpots } = await import('../src/api')
    const added = (await listSpots({ lat: 40.2, lng: -88.3 })).spots.find((s) => s.name === 'Photo pasture')!
    const photos = await listPhotos(added.id)
    expect(photos.daytime.map((p) => p.caption)).toEqual(['the-gate'])
  })
})
