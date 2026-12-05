// GET /spots/search?q=: finding spots by name for the search bar. Pure functions, tested in server/test/search.test.js.
import { ApiError } from '../errors.js';
import { spotId } from './format.js';

const METERS_PER_MILE = 1609.344;

/** "  steel   creek " -> { phrase: 'steel creek', words: ['steel', 'creek'] }, with %, _ and backslash escaped for ilike. 400 unless 2 to 80 characters. */
export function searchTerms(q) {
    const phrase = String(q ?? '').trim().replace(/\s+/g, ' ');
    if (phrase.length < 2 || phrase.length > 80) {
        throw new ApiError(400, 'bad_request', 'Search for 2 to 80 characters.', { q: 'Use 2 to 80 characters.' });
    }
    const escape = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
    return { phrase: escape(phrase), words: [...new Set(phrase.toLowerCase().split(' '))].slice(0, 6).map(escape) };
}

/** A find_spots row -> SpotMatch (contract). */
export function toMatch(row) {
    return {
        id: spotId(row),
        name: row.name,
        state: row.state,
        kind: row.kind ?? 'member_spot',
        lat: row.lat,
        lng: row.lng,
        distanceMi: Math.round(row.distance_m / METERS_PER_MILE),
        area: row.recreation_area ?? null,
    };
}
