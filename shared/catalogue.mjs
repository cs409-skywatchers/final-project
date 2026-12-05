/** The evidence a list card or pin needs. Spot detail returns all of it; lists stay small. */
export function listEvidence(evidence) {
  if (!evidence) return evidence
  const {report, carriers, nearbyTests, parkingScope, parkingSource, referencePhotos = []} = evidence
  return {report, carriers, nearbyTests, parkingScope, parkingSource, referencePhotos: referencePhotos.slice(0, 1)}
}

// Project a source record once for both the catalogue importer and the demo client.
export function catalogueAccess(spot) {
  const parking = spot.overnightParking?.status
  const observing = spot.observingAccess?.status === 'operator_24h_observing'
  const cell = spot.cell?.status ?? 'unknown'
  const photos = spot.photos ?? []
  const daytime = photos.filter(photo => photo.kind === 'location_reference' || photo.kind === 'operator_photo')
  const night = photos.filter(photo => photo.kind === 'night_reference')
  const hours24 = spot.overnightParking?.standardHours24h
  return {
    parking: parking === 'operator_restriction' ? 'no' : observing || parking === 'operator_allowed_24h' ? 'yes' : 'unknown',
    cell: cell === 'reported_yes' ? 'yes' : cell === 'reported_no' ? 'no' : 'unknown',
    evidence: {
      report: cell,
      carriers: Object.keys(spot.cellEvidence?.carriers ?? {}).sort(),
      nearbyTests: Object.values(spot.cellEvidence?.mobileTests ?? {}).reduce((sum, count) => sum + count, 0),
      parkingScope: observing ? spot.observingAccess.scope : null,
      parkingSource: spot.observingAccess?.source ?? null,
      // Every operator photo (up to four), daytime first. Older readers take the first daytime one as the preview.
      referencePhotos: [...daytime, ...night].map(({url, caption, credit, kind}) => ({url, caption, credit, kind})),
      // Carrier -> networks the FCC map predicts outdoors, e.g. {"Verizon": ["4G LTE", "5G"]}.
      networks: spot.cellEvidence?.carriers ?? {},
      cellNote: spot.cell?.operatorValue ?? null,
      agency: spot.agency || null,
      recreationArea: spot.recreationArea || null,
      operatorPage: spot.operatorPage || null,
      booking: spot.booking ?? null,
      nearestTown: spot.nearestCity ? { name: spot.nearestCity.name, mi: Math.round(spot.nearestCity.distanceKm / 1.609344) } : null,
      // Modelled zenith sky brightness; higher is darker (22 is about as dark as Earth gets).
      skyBrightness: spot.zenithMagArcsec2 ?? null,
      open24h: typeof hours24 === 'boolean' ? hours24 : null,
      parkingCapacity: Number.isInteger(spot.parkingCapacity) ? spot.parkingCapacity : null,
      notes: spot.operatorNotes || null,
      source: spot.source ?? null,
    },
  }
}
