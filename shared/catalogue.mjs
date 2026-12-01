// Project a source record once for both the catalogue importer and the demo client.
export function catalogueAccess(spot) {
  const parking = spot.overnightParking?.status
  const observing = spot.observingAccess?.status === 'operator_24h_observing'
  const cell = spot.cell?.status ?? 'unknown'
  const photos = spot.photos ?? []
  const daytime = photos.find(photo => photo.kind === 'location_reference' || photo.kind === 'operator_photo')
  const night = photos.find(photo => photo.kind === 'night_reference')
  return {
    parking: parking === 'operator_restriction' ? 'no' : observing || parking === 'operator_allowed_24h' ? 'yes' : 'unknown',
    cell: cell === 'reported_yes' ? 'yes' : cell === 'reported_no' ? 'no' : 'unknown',
    evidence: {
      report: cell,
      carriers: Object.keys(spot.cellEvidence?.carriers ?? {}).sort(),
      nearbyTests: Object.values(spot.cellEvidence?.mobileTests ?? {}).reduce((sum, count) => sum + count, 0),
      parkingScope: observing ? spot.observingAccess.scope : null,
      parkingSource: spot.observingAccess?.source ?? null,
      referencePhotos: [daytime, night].filter(Boolean).map(({url, caption, credit, kind}) => ({url, caption, credit, kind})),
    },
  }
}
