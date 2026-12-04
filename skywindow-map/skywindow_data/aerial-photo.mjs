// Request a USGS National Map aerial image centered on the actual pin. The
// Web Mercator bounds cover about 1080 by 720 ground meters at this latitude.
export function aerialPhoto(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 85 || Math.abs(lng) > 180) return null
  const radians = Math.PI / 180
  const x = 6378137 * lng * radians
  const y = 6378137 * Math.asinh(Math.tan(lat * radians))
  const h = 360 / Math.cos(lat * radians)
  const w = h * 1.5
  const bbox = [x - w, y - h, x + w, y + h].map(Math.round).join(',')
  const query = new URLSearchParams({ bbox, bboxSR: '3857', imageSR: '3857', size: '480,320', format: 'jpg', f: 'image' })
  return {
    url: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export?' + query,
    caption: 'Aerial view of the campground area', credit: 'USGS The National Map', kind: 'aerial_reference',
  }
}
