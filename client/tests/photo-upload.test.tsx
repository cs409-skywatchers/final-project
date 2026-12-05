import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { parseExif } from '../src/lib/exif'
import { asMember, renderApp } from './render'

const SPOT = '/spots/atlas%3A233496'

/** A JPEG holding only an EXIF block (big-endian): make, model, exposure, f-number, ISO and focal length. */
function jpegWithExif() {
  const bytes: number[] = []
  const u16 = (n: number) => bytes.push(n >> 8, n & 255)
  const u32 = (n: number) => { u16(n >>> 16); u16(n & 0xffff) }
  // TIFF: header, IFD0 at 8 with Make, Model and the Exif pointer; Exif IFD after it; then the values.
  const make = 'SONY\0', model = 'ILCE-7M3\0'
  const ifd0 = 8, ifd0Size = 2 + 3 * 12 + 4
  const exif = ifd0 + ifd0Size, exifSize = 2 + 4 * 12 + 4
  let data = exif + exifSize
  const makeAt = data; data += make.length
  const modelAt = data; data += model.length
  const rationals = data
  const tiff: number[] = []
  bytes.length = 0
  bytes.push(0x4d, 0x4d); u16(42); u32(ifd0)
  u16(3)
  u16(0x010f); u16(2); u32(make.length); u32(makeAt)
  u16(0x0110); u16(2); u32(model.length); u32(modelAt)
  u16(0x8769); u16(4); u32(1); u32(exif)
  u32(0)
  u16(4)
  u16(0x829a); u16(5); u32(1); u32(rationals)
  u16(0x829d); u16(5); u32(1); u32(rationals + 8)
  u16(0x8827); u16(3); u32(1); u16(3200); u16(0)
  u16(0x920a); u16(5); u32(1); u32(rationals + 16)
  u32(0)
  for (const c of make + model) bytes.push(c.charCodeAt(0))
  u32(15); u32(1); u32(18); u32(10); u32(20); u32(1) // 15 s, f/1.8, 20 mm
  tiff.push(...bytes)
  const app1 = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff]
  const len = app1.length + 2
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, len >> 8, len & 255, ...app1, 0xff, 0xd9])
}

describe('Adding photos to a Review', () => {
  it('reads camera settings from a JPEG and ignores files without them', () => {
    expect(parseExif(jpegWithExif().buffer)).toEqual({ camera: 'SONY ILCE-7M3', lens: '20', aperture: '1.8', shutter: '15', iso: '3200' })
    expect(parseExif(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer)).toEqual({})
    expect(parseExif(new Uint8Array([0xff, 0xd8, 0xff]).buffer)).toEqual({})
  })

  // Protects: each attached photo shows its own preview, its settings fill in from the file,
  // and settings can be carried to the next photo or all of them instead of being typed again.
  // Fails when previews stop opening, EXIF is not read, or a copy writes to the wrong photo.
  it('previews each photo, fills settings from the file, and copies them to the next photo or all', async () => {
    await asMember()
    const { user } = renderApp(`${SPOT}/review`)
    const input = await screen.findByLabelText('Choose photos')
    await user.upload(input, [
      new File([jpegWithExif()], 'milky-way.jpg', { type: 'image/jpeg' }),
      new File(['x'], 'second.png', { type: 'image/png' }),
      new File(['y'], 'third.png', { type: 'image/png' }),
    ])

    const photo = (n: number) => screen.getByRole('group', { name: `Photo ${n}` })
    await waitFor(() => expect(within(photo(1)).getByLabelText('ISO')).toHaveValue('3200'))
    expect(within(photo(1)).getByText('Filled in from the photo. Check them, or change anything.')).toBeVisible()
    expect(within(photo(1)).getByText(/milky-way\.jpg · \d+ KB/)).toBeVisible()
    expect(within(photo(2)).getByLabelText('ISO')).toHaveValue('')

    await user.click(within(photo(2)).getByRole('button', { name: 'Copy from photo 1' }))
    expect(within(photo(2)).getByLabelText('Camera model')).toHaveValue('SONY ILCE-7M3')
    expect(within(photo(3)).getByLabelText('Camera model')).toHaveValue('')

    await user.clear(within(photo(2)).getByLabelText('ISO'))
    await user.type(within(photo(2)).getByLabelText('ISO'), '6400')
    await user.click(within(photo(2)).getByRole('button', { name: 'Use for all 3 photos' }))
    for (const n of [1, 2, 3]) expect(within(photo(n)).getByLabelText('ISO')).toHaveValue('6400')

    await user.click(within(photo(1)).getByRole('button', { name: 'Preview photo 1' }))
    const viewer = screen.getByRole('dialog', { name: 'Photos of your new photos' })
    expect(within(viewer).getByText('1 / 3')).toBeVisible()
    expect(within(viewer).getByText('SONY ILCE-7M3 · 20mm · f/1.8 · 15s · ISO 6400')).toBeVisible()
  })

  // Protects: daytime photos (the way in) can be posted, and files the server would refuse are caught first.
  // Fails when every photo is posted as night sky, or a HEIC file is sent and fails at the server.
  it('posts a photo as Daytime access, and refuses HEIC before posting', async () => {
    await asMember()
    const { user } = renderApp(`${SPOT}/review`)
    const input = await screen.findByLabelText('Choose photos')
    // The picker's accept list hides HEIC, but drag-and-drop and some pickers still hand it over.
    Object.defineProperty(input, 'files', { configurable: true, value: Object.assign([new File(['h'], 'IMG_0001.heic', { type: 'image/heic' })], { item: () => null }) })
    fireEvent.change(input)
    delete (input as { files?: unknown }).files
    expect(await screen.findByRole('alert')).toHaveTextContent("IMG_0001.heic can't be posted. Use JPEG, PNG or WebP photos.")
    expect(screen.queryByRole('group', { name: 'Photo 1' })).toBeNull()

    await user.upload(input, new File(['g'], 'gate.png', { type: 'image/png' }))
    const kind = screen.getByRole('group', { name: 'What photo 1 shows' })
    await user.click(within(kind).getByRole('button', { name: 'Daytime access' }))
    for (const axis of ['Accessibility', 'Darkness', 'Safety']) await user.click(screen.getByRole('button', { name: `${axis} 4 stars` }))
    await user.click(screen.getByRole('button', { name: 'Post review' }))
    await screen.findByRole('heading', { level: 1, name: 'Forrest W. Bo Wood' })

    const { listPhotos } = await import('../src/api')
    const photos = await listPhotos('atlas:233496')
    expect(photos.daytime.some((p) => p.url)).toBe(true)
    expect(photos.night.some((p) => p.url)).toBe(false)
  })
})
