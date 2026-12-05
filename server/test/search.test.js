// npm test  (no database needed)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchTerms, toMatch } from '../src/spots/search.js';
import { ApiError } from '../src/errors.js';

test('searchTerms splits the words, drops repeats and escapes ilike wildcards', () => {
    assert.deepEqual(searchTerms('  Steel   Creek steel '), { phrase: 'Steel Creek steel', words: ['steel', 'creek'] });
    assert.deepEqual(searchTerms('50%_off').words, ['50\\%\\_off']);
    for (const q of ['', ' a ', undefined, 'x'.repeat(81)]) {
        assert.throws(() => searchTerms(q), (e) => e instanceof ApiError && e.status === 400 && !!e.fields.q);
    }
});

test('toMatch builds a SpotMatch with the catalogue id, miles and park', () => {
    const row = { id: 'uuid-1', source_id: 'atlas:7', name: 'Steel Creek Campground', state: 'AR', kind: 'campground', lat: 36, lng: -93, distance_m: 16093.44, recreation_area: 'Buffalo National River' };
    assert.deepEqual(toMatch(row), { id: 'atlas:7', name: 'Steel Creek Campground', state: 'AR', kind: 'campground', lat: 36, lng: -93, distanceMi: 10, area: 'Buffalo National River' });
    assert.deepEqual([toMatch({ ...row, source_id: null, kind: null, recreation_area: null }).id, toMatch({ ...row, source_id: null, kind: null }).kind], ['uuid-1', 'member_spot']);
});
