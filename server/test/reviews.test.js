// npm test  (no database needed)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reviewSchema } from '../src/reviews/schema.js';
import { toFieldUpdate, toReview } from '../src/spots/format.js';

test('reviewSchema accepts ratings only and fills in the text', () => {
    const r = reviewSchema.parse({ accessibility: 4, darkness: 5, safety: 3 });
    assert.equal(r.text, '');
    assert.equal(r.cameraSettings ?? null, null);
});

test('reviewSchema trims the text and keeps the camera text for the route to check', () => {
    const r = reviewSchema.parse({ accessibility: 1, darkness: 2, safety: 3, text: '  Great sky.  ', cameraSettings: 'f/2 · ISO 800' });
    assert.equal(r.text, 'Great sky.');
    assert.equal(r.cameraSettings, 'f/2 · ISO 800');
});

test('reviewSchema: ratings must be whole numbers from 1 to 5, with a message per field', () => {
    const bad = reviewSchema.safeParse({ accessibility: 0, darkness: 3.5, safety: '4', text: 'x'.repeat(2001) });
    assert.equal(bad.success, false);
    const fields = Object.fromEntries(bad.error.issues.map((i) => [i.path[0], i.message]));
    assert.deepEqual(Object.keys(fields).sort(), ['accessibility', 'darkness', 'safety', 'text']);
    assert.equal(reviewSchema.safeParse({ darkness: 3, safety: 3 }).success, false); // accessibility missing
});

test('toReview and toFieldUpdate use the migration 005 columns, and fall back when absent', () => {
    const row = {
        id: 'r1', rating_access: 4, rating_darkness: 5, rating_safety: 3, body: 'Nice', created_at: '2026-12-01T00:00:00Z',
        camera_settings: 'f/2 · ISO 800', updated_at: '2026-12-02T00:00:00Z', users: { id: 'u1', username: 'ahilan' },
    };
    const review = toReview(row, 'atlas:1');
    assert.equal(review.cameraSettings, 'f/2 · ISO 800');
    assert.equal(review.updatedAt, '2026-12-02T00:00:00Z');
    const plain = toReview({ ...row, camera_settings: undefined, updated_at: null, body: null }, 'atlas:1');
    assert.deepEqual([plain.cameraSettings, plain.updatedAt, plain.text], [null, null, '']);

    const update = { id: 'f1', message: 'Gate closed', created_at: '2026-12-01T00:00:00Z', users: null };
    assert.equal(toFieldUpdate({ ...update, kind: 'gate_closure' }, 'atlas:1').kind, 'gate_closure');
    assert.equal(toFieldUpdate(update, 'atlas:1').kind, 'other');
});

// Protects: the night of the visit (reviews.visited_on) is a real calendar date that has happened.
test('reviewSchema: visitedOn is an optional past date', () => {
    const ok = (visitedOn) => reviewSchema.parse({ accessibility: 3, darkness: 3, safety: 3, visitedOn }).visitedOn;
    assert.equal(ok('2026-08-14'), '2026-08-14');
    assert.equal(ok(''), null);
    assert.equal(ok(undefined), null);
    for (const bad of ['2999-01-01', '14/08/2026', '2026-02-31', '1985-01-01', 20260814]) {
        const r = reviewSchema.safeParse({ accessibility: 3, darkness: 3, safety: 3, visitedOn: bad });
        assert.equal(r.success, false, String(bad));
        assert.equal(r.error.issues[0].path[0], 'visitedOn');
    }
    const row = { id: 'r', rating_access: 3, rating_darkness: 3, rating_safety: 3, visited_on: '2026-08-14', created_at: 'x', users: null };
    assert.equal(toReview(row, 's').visitedOn, '2026-08-14');
    assert.equal(toFieldUpdate({ id: 'f', message: 'm', created_at: 'x', updated_at: '2026-12-02T00:00:00Z' }, 's').updatedAt, '2026-12-02T00:00:00Z');
});
