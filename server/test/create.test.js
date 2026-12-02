// POST /spots request checking and row building (no database needed).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fieldsFrom, fromAnswer, newSpotSchema, pickNearest, toInsertRow } from '../src/spots/create.js';
import { toSummary } from '../src/spots/format.js';

// What client/src/pages/AddSpot.tsx sends.
const request = {
  name: '  Sangamon River overlook  ',
  lat: 40.1,
  lng: -88.2,
  overnightParking: 'yes',
  cellService: 'unknown',
  parkingNote: 'Roadside pullout',
  terrain: '',
  gettingThere: null,
  hazards: ['wildlife', 'wildlife', 'unlit_trail'],
  viewingDirections: [],
};

test('a valid request is trimmed and cleaned', () => {
  const r = newSpotSchema.safeParse(request);
  assert.ok(r.success);
  assert.equal(r.data.name, 'Sangamon River overlook');
  assert.equal(r.data.terrain, null); // empty -> null
  assert.equal(r.data.gettingThere, null);
  assert.equal(r.data.horizon, null); // missing -> null
  assert.deepEqual(r.data.hazards, ['wildlife', 'unlit_trail']); // duplicates dropped
  assert.deepEqual(r.data.viewingDirections, []); // [] stays "none reported"
});

test('bad fields come back as { field: message }', () => {
  const r = newSpotSchema.safeParse({ ...request, name: '   ', lat: 95, cellService: 'maybe', hazards: ['bears'] });
  assert.equal(r.success, false);
  const fields = fieldsFrom(r.error);
  assert.equal(fields.name, 'Name the Spot.');
  assert.equal(fields.lat, 'Must be from -90 to 90.');
  assert.equal(fields.cellService, 'Choose yes, no or unknown.');
  assert.match(fields.hazards, /must be one of/);
  assert.equal(fieldsFrom(newSpotSchema.safeParse({}).error).lng, 'Must be a number.');
});

test('fromAnswer', () => {
  assert.equal(fromAnswer('yes'), true);
  assert.equal(fromAnswer('no'), false);
  assert.equal(fromAnswer('unknown'), null);
});

test('pickNearest skips member spots and spots without a Bortle', () => {
  const rows = [
    { source_id: null, bortle: 2, distance_m: 10 }, // member spot
    { source_id: 'atlas:2', bortle: null, distance_m: 20 },
    { source_id: 'atlas:3', bortle: 4.5, state: 'IL', distance_m: 900 },
    { source_id: 'atlas:4', bortle: 3, state: 'IN', distance_m: 300 },
  ];
  assert.equal(pickNearest(rows).source_id, 'atlas:4');
  assert.equal(pickNearest([]), null);
});

test('toInsertRow and the 201 response', () => {
  const body = newSpotSchema.parse(request);
  const row = toInsertRow(body, 'user-1', { state: 'IL', bortle: 4.5 });
  assert.equal(row.location, 'SRID=4326;POINT(-88.2 40.1)');
  assert.equal(row.created_by, 'user-1');
  assert.equal(row.has_overnight_parking, true);
  assert.equal(row.has_cell_service, null);
  assert.equal(row.parking_notes, 'Roadside pullout');
  assert.equal(row.kind, null);

  const summary = toSummary({ id: 'uuid-1', source_id: null, ...row, lat: 40.1, lng: -88.2, distance_m: 0, review_count: 0 });
  assert.equal(summary.id, 'uuid-1');
  assert.equal(summary.kind, 'member_spot');
  assert.equal(summary.bortleBasis, 'nearby_catalogue');
  const sampled = toInsertRow(body, 'user-1', { state: 'IL', bortle: 4.5 }, 6);
  assert.equal(sampled.bortle_at_pin, true);
  assert.equal(sampled.bortle, 6);
  assert.equal(summary.estimatedBortle, 4.5);
  assert.equal(summary.overnightParking, 'yes');
  assert.equal(summary.distanceMi, 0);
  assert.equal(summary.rating, null);
});
