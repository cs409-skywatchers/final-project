/**
 * Reads the camera settings a JPEG carries in its EXIF block, so a Member does not have to type them.
 * Only what the Review form asks for: camera model, focal length, aperture, shutter speed, ISO, the lens and when it was taken.
 * Returns {} for anything that is not a JPEG with EXIF (PNG, HEIC, a stripped export), never throws.
 */
export interface ExifSettings {
  camera?: string; lens?: string; aperture?: string; shutter?: string; iso?: string
  /** The lens's own name, e.g. "FE 20mm F1.8 G". */
  lensModel?: string
  /** DateTimeOriginal as "YYYY-MM-DDTHH:MM:SS", the camera's local clock (no time zone). */
  takenAt?: string
}

const trim = (n: number) => String(Math.round(n * 10) / 10)

export function parseExif(buf: ArrayBuffer): ExifSettings {
  try {
    const v = new DataView(buf)
    if (v.getUint16(0) !== 0xffd8) return {}
    let p = 2
    while (p + 4 < v.byteLength) {
      const marker = v.getUint16(p)
      const size = v.getUint16(p + 2)
      if (marker === 0xffe1 && v.getUint32(p + 4) === 0x45786966) return readTiff(v, p + 10) // "Exif"
      if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) return {} // not a marker, or the image data began
      p += 2 + size
    }
  } catch { /* a truncated or odd file has no settings we can trust */ }
  return {}
}

function readTiff(v: DataView, start: number): ExifSettings {
  const le = v.getUint16(start) === 0x4949
  const u16 = (o: number) => v.getUint16(start + o, le)
  const u32 = (o: number) => v.getUint32(start + o, le)
  const tags = (ifd: number) => {
    const out = new Map<number, { type: number; count: number; at: number }>()
    const n = u16(ifd)
    for (let i = 0; i < n; i++) {
      const e = ifd + 2 + i * 12
      const type = u16(e + 2), count = u32(e + 4)
      const bytes = count * ({ 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 }[type] ?? 1)
      out.set(u16(e), { type, count, at: bytes <= 4 ? e + 8 : u32(e + 8) })
    }
    return out
  }
  const text = (t?: { count: number; at: number }) => {
    if (!t) return undefined
    let s = ''
    for (let i = 0; i < t.count; i++) { const c = v.getUint8(start + t.at + i); if (!c) break; s += String.fromCharCode(c) }
    return s.trim() || undefined
  }
  const ratio = (t?: { at: number }) => {
    if (!t) return undefined
    const d = u32(t.at + 4)
    return d ? u32(t.at) / d : undefined
  }
  const short = (t?: { type: number; at: number }) => (t ? (t.type === 4 ? u32(t.at) : u16(t.at)) : undefined)

  const ifd0 = tags(u32(4))
  const exifAt = ifd0.get(0x8769)
  const exif = exifAt ? tags(u32(exifAt.at)) : new Map()
  const make = text(ifd0.get(0x010f))
  const model = text(ifd0.get(0x0110))
  const focal = ratio(exif.get(0x920a))
  const f = ratio(exif.get(0x829d))
  const t = ratio(exif.get(0x829a))
  const iso = short(exif.get(0x8827))
  const lensModel = text(exif.get(0xa434))
  const taken = text(exif.get(0x9003))?.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}:\d{2}:\d{2})$/)
  return {
    // Most cameras repeat the make in the model ("Canon EOS R6"); others do not ("NIKON CORPORATION" + "Z 6").
    ...(model && { camera: make && !model.toLowerCase().startsWith(make.split(' ')[0].toLowerCase()) ? `${make.split(' ')[0]} ${model}` : model }),
    ...(focal && { lens: trim(focal) }),
    ...(f && { aperture: trim(f) }),
    ...(t && { shutter: t >= 1 ? trim(t) : `1/${Math.round(1 / t)}` }),
    ...(iso && { iso: String(iso) }),
    ...(lensModel && { lensModel }),
    ...(taken && taken[1] !== '0000' && { takenAt: `${taken[1]}-${taken[2]}-${taken[3]}T${taken[4]}` }),
  }
}

/** The settings in the first 256 KB of a photo, where EXIF lives. */
export async function readExif(file: File): Promise<ExifSettings> {
  try {
    const head = file.slice(0, 256 * 1024)
    const buf = typeof head.arrayBuffer === 'function' ? await head.arrayBuffer() : await new Response(head).arrayBuffer()
    return parseExif(buf)
  } catch {
    return {}
  }
}
