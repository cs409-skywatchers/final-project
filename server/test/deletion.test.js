// npm test  (no database needed: a small in-memory stand-in for the Supabase client)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { deleteAccount, deleteFieldUpdate, deletePhoto, deleteReview, deleteSpot } from '../src/deletion.js';
import { ApiError } from '../src/errors.js';
import { toDetail } from '../src/spots/format.js';

/**
 * Just the query-builder calls deletion.js makes: select (with head counts), delete,
 * eq/neq filters, maybeSingle, and storage remove. Deletes cascade like the real schema.
 */
function fakeDb(tables) {
    const removed = [];
    const cascade = {
        spots: (row) => {
            for (const t of ['reviews', 'photos', 'status_updates', 'saved_spots']) tables[t] = tables[t].filter((r) => r.spot_id !== row.id);
        },
        users: (row) => {
            for (const t of ['reviews', 'photos', 'status_updates', 'saved_spots']) tables[t] = tables[t].filter((r) => r.user_id !== row.id);
            for (const s of tables.spots) if (s.created_by === row.id) s.created_by = null;
        },
    };
    const query = (table) => {
        const filters = [];
        let mode = 'select';
        let head = false;
        const matches = () => tables[table].filter((r) => filters.every((f) => f(r)));
        const run = () => {
            if (mode === 'delete') {
                const gone = matches();
                tables[table] = tables[table].filter((r) => !gone.includes(r));
                for (const row of gone) cascade[table]?.(row);
                return { data: gone, error: null };
            }
            const rows = matches();
            return head ? { data: null, count: rows.length, error: null } : { data: rows, error: null };
        };
        const builder = {
            select(_columns, options) { head = !!options?.head; return builder; },
            delete() { mode = 'delete'; return builder; },
            eq(column, value) { filters.push((r) => r[column] === value); return builder; },
            neq(column, value) { filters.push((r) => r[column] !== value); return builder; },
            maybeSingle: async () => ({ data: run().data[0] ?? null, error: null }),
            then: (resolve, reject) => Promise.resolve(run()).then(resolve, reject),
        };
        return builder;
    };
    // Mirrors delete_member_spot in 007_delete_member_spot.sql.
    const rpc = async (name, { spot_uuid, member }) => {
        assert.equal(name, 'delete_member_spot');
        const spot = tables.spots.find((s) => s.id === spot_uuid);
        const result = (status, paths = []) => ({ data: { status, paths }, error: null });
        if (!spot) return result('not_found');
        if (spot.created_by == null || spot.created_by !== member) return result('forbidden');
        const byOthers = ['reviews', 'photos', 'status_updates'].some((t) =>
            tables[t].some((r) => r.spot_id === spot_uuid && r.user_id !== member));
        if (byOthers) return result('conflict');
        const paths = tables.photos.filter((p) => p.spot_id === spot_uuid && p.storage_path).map((p) => p.storage_path);
        tables.spots = tables.spots.filter((s) => s !== spot);
        cascade.spots(spot);
        return result('deleted', paths);
    };
    return {
        tables, removed, rpc,
        from: query,
        storage: { from: () => ({ remove: async (paths) => { removed.push(...paths); return { error: null }; } }) },
    };
}

const ME = 'u-me';
const OTHER = 'u-other';

function world() {
    return fakeDb({
        users: [{ id: ME, password_hash: bcrypt.hashSync('right-password', 4) }, { id: OTHER, password_hash: 'x' }],
        spots: [
            { id: 's-mine', created_by: ME },
            { id: 's-shared', created_by: ME },
            { id: 's-catalogue', created_by: null },
        ],
        reviews: [
            { id: 'r1', spot_id: 's-mine', user_id: ME },
            { id: 'r2', spot_id: 's-shared', user_id: OTHER },
            { id: 'r3', spot_id: 's-catalogue', user_id: ME },
        ],
        photos: [
            { id: 'p1', spot_id: 's-mine', user_id: ME, storage_path: 'spots/s-mine/p1.jpg' },
            { id: 'p2', spot_id: 's-catalogue', user_id: ME, storage_path: 'spots/s-catalogue/p2.jpg' },
            { id: 'p3', spot_id: 's-catalogue', user_id: OTHER, storage_path: 'spots/s-catalogue/p3.jpg' },
        ],
        status_updates: [],
        saved_spots: [{ user_id: ME, spot_id: 's-catalogue' }],
    });
}

const rejectsWith = (promise, status, code) =>
    assert.rejects(promise, (err) => err instanceof ApiError && err.status === status && err.code === code);

test('deleteReview removes only the caller\'s Review on that Spot, and 404s when there is none', async () => {
    const db = world();
    await deleteReview(db, 's-catalogue', ME);
    assert.deepEqual(db.tables.reviews.map((r) => r.id), ['r1', 'r2']);
    await rejectsWith(deleteReview(db, 's-catalogue', ME), 404, 'not_found');
    await rejectsWith(deleteReview(db, 's-shared', ME), 404, 'not_found'); // r2 is someone else's
    assert.equal(db.tables.reviews.length, 2);
});

test('deleteSpot deletes the creator\'s Spot with its own posts and photo files', async () => {
    const db = world();
    await deleteSpot(db, 's-mine', ME);
    assert.deepEqual(db.tables.spots.map((s) => s.id), ['s-shared', 's-catalogue']);
    assert.ok(!db.tables.reviews.some((r) => r.spot_id === 's-mine'));
    assert.deepEqual(db.removed, ['spots/s-mine/p1.jpg']);
});

test('deleteSpot refuses catalogue Spots, other Members\' Spots and Spots others posted on', async () => {
    const db = world();
    await rejectsWith(deleteSpot(db, 's-catalogue', ME), 403, 'forbidden');
    await rejectsWith(deleteSpot(db, 's-mine', OTHER), 403, 'forbidden');
    await rejectsWith(deleteSpot(db, 's-shared', ME), 409, 'conflict');
    await rejectsWith(deleteSpot(db, 's-missing', ME), 404, 'not_found');
    assert.equal(db.tables.spots.length, 3);
    assert.deepEqual(db.removed, []);
});

test('deleteAccount checks the password, then removes the Member\'s posts and files but keeps their Spots', async () => {
    const db = world();
    await assert.rejects(deleteAccount(db, ME, 'wrong'), (err) => err.status === 422 && 'password' in err.fields);
    assert.equal(db.tables.users.length, 2);

    await deleteAccount(db, ME, 'right-password');
    assert.deepEqual(db.tables.users.map((u) => u.id), [OTHER]);
    assert.deepEqual(db.tables.reviews.map((r) => r.id), ['r2']);
    assert.deepEqual(db.tables.photos.map((p) => p.id), ['p3']);
    assert.deepEqual(db.tables.saved_spots, []);
    assert.deepEqual(db.tables.spots.map((s) => [s.id, s.created_by]), [['s-mine', null], ['s-shared', null], ['s-catalogue', null]]);
    assert.deepEqual(db.removed.sort(), ['spots/s-catalogue/p2.jpg', 'spots/s-mine/p1.jpg']);

    await rejectsWith(deleteAccount(db, ME, 'right-password'), 401, 'unauthorized'); // already gone
});

test('toDetail reports who added a Spot, and null for catalogue Spots', () => {
    const row = { id: 'u', source_id: null, name: 'Pin', lat: 1, lng: 2, distance_m: 0 };
    const none = { reviews: [], fieldUpdates: [], heroPhoto: null };
    assert.deepEqual(toDetail(row, { ...none, addedBy: { id: ME, username: 'me', extra: 1 } }).addedBy, { id: ME, username: 'me' });
    assert.equal(toDetail(row, none).addedBy, null);
});

// Protects: a Member deletes only their own photos and field updates, and a deleted photo's file goes too.
test('deletePhoto and deleteFieldUpdate remove only the caller\'s own post on that Spot', async () => {
    const db = world();
    db.tables.status_updates.push({ id: 'f1', spot_id: 's-catalogue', user_id: ME }, { id: 'f2', spot_id: 's-catalogue', user_id: OTHER });

    await rejectsWith(deletePhoto(db, 's-catalogue', 'p3', ME), 404, 'not_found'); // someone else's
    await rejectsWith(deletePhoto(db, 's-mine', 'p2', ME), 404, 'not_found'); // wrong Spot
    await deletePhoto(db, 's-catalogue', 'p2', ME);
    assert.deepEqual(db.tables.photos.map((p) => p.id), ['p1', 'p3']);
    assert.deepEqual(db.removed, ['spots/s-catalogue/p2.jpg']);

    await rejectsWith(deleteFieldUpdate(db, 's-catalogue', 'f2', ME), 404, 'not_found');
    await deleteFieldUpdate(db, 's-catalogue', 'f1', ME);
    assert.deepEqual(db.tables.status_updates.map((u) => u.id), ['f2']);
});
