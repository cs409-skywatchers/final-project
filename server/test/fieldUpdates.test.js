// npm test  (no database needed)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIELD_UPDATE_KINDS, fieldUpdateSchema } from '../src/fieldupdates/schema.js';

test('every contract kind is accepted and the text is trimmed', () => {
    for (const kind of FIELD_UPDATE_KINDS) {
        assert.deepEqual(fieldUpdateSchema.parse({ kind, text: '  Gate is locked at 10pm.  ' }), {
            kind,
            text: 'Gate is locked at 10pm.',
        });
    }
});

test('the text must be 1 to 280 characters (what status_updates.message holds)', () => {
    assert.equal(fieldUpdateSchema.safeParse({ kind: 'other', text: 'x'.repeat(280) }).success, true);
    for (const text of ['', '   ', 'x'.repeat(281), undefined, 5]) {
        const result = fieldUpdateSchema.safeParse({ kind: 'other', text });
        assert.equal(result.success, false);
        assert.equal(result.error.issues[0].path[0], 'text');
    }
});

test('an unknown or missing kind is rejected on the kind field', () => {
    for (const kind of ['flood', '', undefined, null]) {
        const result = fieldUpdateSchema.safeParse({ kind, text: 'ok' });
        assert.equal(result.success, false);
        assert.equal(result.error.issues[0].path[0], 'kind');
    }
});