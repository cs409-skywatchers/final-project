// The Lorenz numerical tile is a signed delta grid, starting at its southwest corner.
// Match geography.py: 120 cells per degree and 600 cells per tile edge.
import layers from '../data/layers.json' with { type: 'json' }
import scale from './bortle-scale.json' with { type: 'json' }

const size = 600
let cachedTile

async function readTile(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(3500) })
  if (!response.ok) throw new Error('Atlas tile unavailable')
  let bytes = new Uint8Array(await response.arrayBuffer())
  // Some hosts already expand content encoded as gzip.
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  }
  if (bytes.length !== size * size + 1) throw new Error('Incomplete atlas tile')
  return new Int8Array(bytes.buffer)
}

export async function sampleAtlas(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -65 || lat >= 75 || Math.abs(lng) > 180) return null
  const x = Math.floor(((lng + 180) % 360) * 120)
  const y = Math.floor((lat + 65) * 120)
  const year = layers.estimatedBortle.year
  const url = `https://djlorenz.github.io/astronomy/binary_tiles/${year}/binary_tile_${1 + Math.floor(x / size)}_${1 + Math.floor(y / size)}.dat.gz`
  try {
    const delta = cachedTile?.url === url ? cachedTile.data : await readTile(url)
    cachedTile = { url, data: delta }
    const row = y % size
    let value = delta[0] * 128
    for (let r = 0; r <= row; r++) value += delta[1 + r * size]
    for (let c = 1; c <= x % size; c++) value += delta[1 + row * size + c]
    if (value < 0) return null
    const ratio = 5 / 195 * Math.expm1(0.0195 * value)
    const band = scale.breaks.findIndex(cutoff => ratio < cutoff)
    return scale.bands[band === -1 ? scale.bands.length - 1 : band]
  } catch {
    return null
  }
}
