// Trims skywindow-map/data/spots.ndjson into src/mocks/data/spots.json for the mock API.
// Run: npm run mock-spots
import { readFileSync, writeFileSync } from 'node:fs'

const src = new URL('../../skywindow-map/data/spots.ndjson', import.meta.url)
const out = new URL('../src/mocks/data/spots.json', import.meta.url)

// Unknown stays unknown: only a reported yes/no (or an operator restriction) becomes an answer.
const parking = (s) => (s === 'operator_restriction' ? 'no' : 'unknown')
const cell = (s) => (s === 'reported_yes' ? 'yes' : s === 'reported_no' ? 'no' : 'unknown')

const spots = readFileSync(src, 'utf8')
  .trim()
  .split('\n')
  .map((line) => {
    const s = JSON.parse(line)
    const [lng, lat] = s.location.coordinates
    return {
      id: s._id,
      name: s.name,
      lat: +lat.toFixed(5),
      lng: +lng.toFixed(5),
      state: s.state,
      kind: s.kind,
      bortle: s.bortleEstimate,
      parking: parking(s.overnightParking.status),
      cell: cell(s.cell.status),
      ...(s.feeConfirmedFree ? { free: true } : {}),
    }
  })

writeFileSync(out, JSON.stringify(spots))
console.log(`${spots.length} spots -> ${out.pathname}`)
