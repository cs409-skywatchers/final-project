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