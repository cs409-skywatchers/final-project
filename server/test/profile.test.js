// npm test  (no database needed)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toMyReview, toMySpot } from '../src/spots/format.js';

test('toMySpot uses the catalogue id when there is one, else the uuid', () => {
    const row = { id: 'u-1', source_id: null, name: 'Backyard', state: 'IL', created_at: '2026-12-01T00:00:00Z' };
    assert.deepEqual(toMySpot(row), { id: 'u-1', name: 'Backyard', state: 'IL', createdAt: '2026-12-01T00:00:00Z' });
    assert.equal(toMySpot({ ...row, source_id: 'atlas:1' }).id, 'atlas:1');
    assert.equal(toMySpot({ ...row, state: undefined }).state, null);
});

test('toMyReview is a Review plus the spot name and id', () => {
    const row = {
        id: 'r1', rating_access: 4, rating_darkness: 5, rating_safety: 3, body: 'Nice', visited_on: '2026-11-20',
        created_at: '2026-12-01T00:00:00Z', updated_at: null, camera_settings: null,
        users: { id: 'u1', username: 'ahilan' },
        spots: { id: 's-uuid', source_id: 'atlas:10000167', name: 'Tail Race Campground' },
    };
    const mine = toMyReview(row);
    assert.equal(mine.spotId, 'atlas:10000167');
    assert.equal(mine.spotName, 'Tail Race Campground');
    assert.equal(mine.visitedOn, '2026-11-20');
    assert.deepEqual(mine.author, { id: 'u1', username: 'ahilan' });
    assert.equal(mine.text, 'Nice');
});