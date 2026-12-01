// Atomic, re-runnable import of the catalogue map spots into the `spots` table.
//
//   npm run import:catalogue -- --dry-run   # check the mapping, write nothing
//   npm run import:catalogue                # upsert all catalogue spots
//
// Each row is matched by source_id (the catalogue "_id"), so running it again
// updates the existing rows instead of creating duplicates. Rows keep the same
// uuid, so reviews/photos already attached to them are untouched.
// Requires migrations through 005_catalogue_evidence.sql.
import { readFileSync } from 'node:fs';

import { catalogueAccess } from '../../shared/catalogue.mjs';

const DATA_FILE = process.env.CATALOGUE_FILE || new URL('../../skywindow-map/data/spots.ndjson', import.meta.url);
const dryRun = process.argv.includes('--dry-run');

const asBoolean = answer => answer === 'unknown' ? null : answer === 'yes';

function toRow(d) {
  const { parking, cell, evidence } = catalogueAccess(d);
  const [lng, lat] = d.location.coordinates;
  return {
    source_id: d._id,
    name: d.name.slice(0, 120),
    state: d.state ?? null,
    kind: d.kind ?? null,
    description: d.operatorNotes ?? null,
    // PostGIS reads this text as a geography point. Longitude comes first.
    location: `SRID=4326;POINT(${lng} ${lat})`,
    // Half steps (4.5) are kept: the column is numeric(2,1) since migration 003.
    bortle: d.bortleEstimate ?? null,
    has_overnight_parking: asBoolean(parking),
    catalogue_evidence: evidence,
    parking_capacity: Number.isInteger(d.parkingCapacity) ? d.parkingCapacity : null,
    has_cell_service: asBoolean(cell),
    entrance_fee: d.feeConfirmedFree === true ? 0 : null, // null = unknown
    created_by: null, // catalogue spots have no author
  };
}

const rows = readFileSync(DATA_FILE, 'utf8')
  .trim()
  .split(/\r?\n/)
  .map((line) => toRow(JSON.parse(line)));

console.log(`Read ${rows.length} catalogue spots.`);

if (dryRun) {
  const count = (pick) => rows.reduce((m, r) => ((m[pick(r)] = (m[pick(r)] ?? 0) + 1), m), {});
  console.log('bortle:', count((r) => r.bortle));
  console.log('has_overnight_parking:', count((r) => r.has_overnight_parking));
  console.log('kind:', count((r) => r.kind));
  console.log('state missing:', rows.filter((r) => !/^[A-Z]{2}$/.test(r.state ?? '')).length);
  console.log('has_cell_service:', count((r) => r.has_cell_service));
  console.log('entrance_fee:', count((r) => r.entrance_fee));
  console.log('sample row:', rows[0]);
  console.log('Dry run: nothing written.');
  process.exit(0);
}

// Imported only for real runs, so --dry-run works without a .env.
const { supabase } = await import('../src/db.js');

// One transaction keeps the previous snapshot intact if any row is invalid.
const { data: count, error } = await supabase.rpc('sync_catalogue', { records: rows });
if (error) throw new Error(error.message);
if (count !== rows.length) throw new Error('Unexpected catalogue import count: ' + count);
console.log('Catalogue spots synchronized:', count);
