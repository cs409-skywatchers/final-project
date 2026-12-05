// npm test  (Node's built-in test runner; no database needed)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cameraSettings, filterSpots, toDetail, toSummary, coverPhotos } from '../src/spots/format.js';

const row = {
  id: '29e41a25-a9c5-4f0f-989a-2dfe2c40f2cb',
  source_id: 'atlas:10000167',
  name: 'Tail Race Campground',
  state: 'WY',
  kind: 'campground',
  lat: 42.0244,
  lng: -110.0609,
  bortle: 4.5,
  has_overnight_parking: null,
  has_cell_service: false,
  entrance_fee: 0,
  distance_m: 16093.44, // 10 miles
  review_count: 0,
};

test('toSummary maps a catalogue row to a SpotSummary', () => {
  assert.deepEqual(toSummary(row), {
    id: 'atlas:10000167',
    name: 'Tail Race Campground',
    lat: 42.0244,
    lng: -110.0609,
    state: 'WY',
    kind: 'campground',
    estimatedBortle: 4.5,
    overnightParking: 'unknown',
    cellService: 'no',
    free: true,
    distanceMi: 10,
    rating: null,
  });
});

test('a user-added spot (no source_id) uses its uuid; fees map to free', () => {
  const s = toSummary({ ...row, source_id: null, entrance_fee: '5.00' });
  assert.equal(s.id, row.id);
  assert.equal(s.free, false);
  assert.equal(toSummary({ ...row, entrance_fee: null }).free, null);
});

test('rating averages the three categories', () => {
  const rated = { ...row, review_count: 2, avg_access: '4.5', avg_darkness: '5', avg_safety: '3.5' };
  assert.deepEqual(toSummary(rated).rating, { average: 4.3, count: 2 });
  assert.deepEqual(toDetail(rated, { reviews: [], fieldUpdates: [], heroPhoto: null }).rating, {
    average: 4.3, count: 2, accessibility: 4.5, darkness: 5, safety: 3.5,
  });
});

test('filterSpots: yes-only filters, hiddenUnknown, darkest then nearest', () => {
  const s = (id, bortle, distanceMi, overnightParking, cellService) =>
    ({ id, estimatedBortle: bortle, distanceMi, overnightParking, cellService });
  const all = [
    s('a', 3, 50, 'yes', 'yes'),
    s('b', 2, 80, 'yes', 'unknown'),
    s('c', 2, 10, 'unknown', 'yes'),
    s('d', 3, 5, 'no', 'yes'),
    s('e', 4.5, 1, 'yes', 'yes'),
  ];

  assert.deepEqual(filterSpots(all).spots.map((x) => x.id), ['c', 'b', 'd', 'a', 'e']);

  const parking = filterSpots(all, { overnightParking: true });
  assert.deepEqual(parking.spots.map((x) => x.id), ['b', 'a', 'e']);
  assert.deepEqual(parking.hiddenUnknown, { overnightParking: 1, cellService: 0 }); // c

  const both = filterSpots(all, { overnightParking: true, cellService: true });
  assert.deepEqual(both.spots.map((x) => x.id), ['a', 'e']);
  assert.deepEqual(both.hiddenUnknown, { overnightParking: 1, cellService: 1 }); // c, b
});

test('filterSpots: kinds and confirmed-free entry, before the yes-only filters', () => {
  const s = (id, kind, free, overnightParking = 'yes') =>
    ({ id, kind, free, overnightParking, cellService: 'yes', estimatedBortle: 3, distanceMi: 1 });
  const all = [s('camp', 'campground', true), s('lot', 'parking_lot', null), s('park', 'state_park_reference', false), s('camp2', 'campground', null, 'unknown')];

  assert.deepEqual(filterSpots(all, { kinds: ['campground', 'parking_lot'] }).spots.map((x) => x.id), ['camp', 'lot', 'camp2']);
  assert.deepEqual(filterSpots(all, { free: true }).spots.map((x) => x.id), ['camp']);
  // hiddenUnknown counts only the Spots that pass the kind filter.
  const parking = filterSpots(all, { kinds: ['campground'], overnightParking: true });
  assert.deepEqual(parking.spots.map((x) => x.id), ['camp']);
  assert.deepEqual(parking.hiddenUnknown, { overnightParking: 1, cellService: 0 });
});

test('cameraSettings formats like the contract example', () => {
  assert.equal(
    cameraSettings({ camera_model: 'Sony A7 III', focal_length_mm: '20.0', aperture: '1.8', shutter_seconds: '15.000000', iso: 3200 }),
    'Sony A7 III · 20mm · f/1.8 · 15s · ISO 3200'
  );
  assert.equal(cameraSettings({ shutter_seconds: '0.004000' }), '1/250s');
  assert.equal(cameraSettings({}), null);
  assert.equal(cameraSettings(null), null);
});

test('toDetail fills the SpotDetail fields', () => {
  const d = toDetail(
    { ...row, access_tips: 'Pullout past mile 4', terrain: null, horizon_notes: 'Open south', parking_notes: null, photo_count: 2 },
    {
      reviews: [{ id: 'r1', rating_access: 4, rating_darkness: 5, rating_safety: 4, body: 'Great', created_at: '2026-11-01T00:00:00Z', users: { id: 'u1', username: 'nate' } }],
      fieldUpdates: [{ id: 'f1', message: 'Road washed out', created_at: '2026-11-02T00:00:00Z', users: null }],
      heroPhoto: { camera_model: 'Sony A7 III', iso: 3200 },
    }
  );
  assert.equal(d.gettingThere, 'Pullout past mile 4');
  assert.equal(d.horizon, 'Open south');
  assert.equal(d.photoCount, 2);
  assert.equal(d.heroCameraSettings, 'Sony A7 III · ISO 3200');
  assert.equal(d.reviews[0].spotId, 'atlas:10000167');
  assert.deepEqual(d.reviews[0].author, { id: 'u1', username: 'nate' });
  assert.equal(d.fieldUpdates[0].author.username, 'Former member');
  assert.equal(d.fieldUpdates[0].kind, 'other');
  assert.equal(d.hazards, null); // unknown when get_spot doesn't say
  assert.equal(d.viewingDirections, null);
});

test('toDetail passes hazards and viewing directions through, keeping [] as "none reported"', () => {
  const d = toDetail(
    { ...row, hazards: ['wildlife', 'unlit_trail'], viewing_directions: [] },
    { reviews: [], fieldUpdates: [], heroPhoto: null }
  );
  assert.deepEqual(d.hazards, ['wildlife', 'unlit_trail']);
  assert.deepEqual(d.viewingDirections, []);
});

test('spot details preserve catalogue evidence alongside member hazards and directions', () => {
  const evidence = { parkingScope: 'While observing only', carriers: ['Verizon'] };
  const spot = { ...row, catalogue_evidence: evidence, hazards: ['unlit_trail'], viewing_directions: [] };
  const detail = toDetail(spot, { reviews: [], fieldUpdates: [], heroPhoto: null });
  assert.equal(detail.parkingNote, evidence.parkingScope);
  assert.deepEqual(detail.hazards, ['unlit_trail']);
  assert.deepEqual(detail.viewingDirections, []);
  assert.deepEqual(detail.evidence, evidence);
  assert.equal(toDetail({ ...spot, parking_notes: 'Use the east lot' },
    { reviews: [], fieldUpdates: [], heroPhoto: null }).parkingNote, 'Use the east lot');
});

// Protects: lists stay light (one reference photo, no catalogue facts) while Spot detail gets everything the catalogue knows.
// Fails when GET /spots starts carrying notes, links and every photo for thousands of Spots, or detail loses them.
test('lists carry a light catalogue evidence; detail carries all of it', () => {
  const photo = (n) => ({ url: `https://x/${n}.jpg`, caption: `Photo ${n}`, credit: 'NPS', kind: 'operator_photo' });
  const evidence = {
    report: 'unknown', carriers: ['Verizon'], nearbyTests: 0, parkingScope: null, parkingSource: null,
    referencePhotos: [photo(1), photo(2), photo(3)], networks: { Verizon: ['5G'] }, agency: 'NPS', notes: 'Paved lot.',
  };
  const listed = toSummary({ ...row, catalogue_evidence: evidence }).evidence;
  assert.deepEqual(listed.referencePhotos, [photo(1)]);
  assert.equal(listed.agency, undefined);
  assert.equal(listed.notes, undefined);
  const detail = toDetail({ ...row, catalogue_evidence: evidence }, { reviews: [], fieldUpdates: [], heroPhoto: null }).evidence;
  assert.deepEqual(detail, evidence);
});

test('coverPhotos picks the first night photo, else the first daytime one, per spot', () => {
  const rows = [
    { spot_id: 'a', kind: 'daytime', storage_path: 'a/1.jpg', caption: 'Gate', created_at: '2026-01-01', users: { username: 'kim' } },
    { spot_id: 'a', kind: 'night', storage_path: 'a/3.jpg', caption: '', created_at: '2026-03-01', users: { username: 'lee' } },
    { spot_id: 'a', kind: 'night', storage_path: 'a/2.jpg', caption: 'Core', created_at: '2026-02-01', users: null },
    { spot_id: 'b', kind: 'daytime', storage_path: 'b/2.jpg', caption: '', created_at: '2026-02-01', users: { username: 'kim' } },
    { spot_id: 'b', kind: 'daytime', storage_path: 'b/1.jpg', caption: 'Lot', created_at: '2026-01-01', users: { username: 'kim' } },
    { spot_id: 'c', kind: 'night', storage_path: null, caption: '', created_at: '2026-01-01', users: null },
  ];
  const covers = coverPhotos(rows, (p) => `https://x/${p}`);
  assert.deepEqual(covers.get('a'), { url: 'https://x/a/2.jpg', caption: 'Core', credit: 'Former member' });
  assert.deepEqual(covers.get('b'), { url: 'https://x/b/1.jpg', caption: 'Lot', credit: 'kim' });
  assert.equal(covers.has('c'), false);
});
