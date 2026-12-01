// One-time (and safely re-runnable) import of the catalogue map spots into the `spots` table.
//
//   npm run import:catalogue -- --dry-run   # check the mapping, write nothing
//   npm run import:catalogue                # upsert all catalogue spots
//
// Each row is matched by source_id (the catalogue "_id"), so running it again
// updates the existing rows instead of creating duplicates. Rows keep the same
// uuid, so reviews/photos already attached to them are untouched.
// Requires migration 003_spot_source_id.sql (source_id, state, kind, half-step bortle, nullable parking).
import { readFileSync } from 'node:fs';

const DATA_FILE = new URL('../../skywindow-map/data/spots.ndjson', import.meta.url);
const BATCH_SIZE = 500;
const dryRun = process.argv.includes('--dry-run');

// Catalogue cell.status -> spots.has_cell_service (null = unknown).
// "reported_limited" / "reported_conditional" stay null: there is some signal,
// but not enough to promise it. The full detail is still in the catalogue file.
const CELL = { reported_yes: true, reported_no: false };

function toRow(d) {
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
    // "operator_restriction" = the operator says no overnight parking. Everything
    // else is unknown (null). Same rule as client/scripts/build-mock-spots.mjs.
    has_overnight_parking: d.overnightParking?.status === 'operator_restriction' ? false : null,
    parking_capacity: Number.isInteger(d.parkingCapacity) ? d.parkingCapacity : null,
    has_cell_service: CELL[d.cell?.status] ?? null,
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

let done = 0;
for (let i = 0; i < rows.length; i += BATCH_SIZE) {
  const batch = rows.slice(i, i + BATCH_SIZE);
  const { error } = await supabase.from('spots').upsert(batch, { onConflict: 'source_id' });
  if (error) {
    console.error(`Batch starting at row ${i} failed: ${error.message}`);
    process.exit(1);
  }
  done += batch.length;
  console.log(`Upserted ${done}/${rows.length}`);
}

const { count, error } = await supabase
  .from('spots')
  .select('id', { count: 'exact', head: true })
  .not('source_id', 'is', null);
console.log(error ? `Count check failed: ${error.message}` : `Catalogue spots in database: ${count}`);
