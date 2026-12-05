// npm test  (no database needed)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { readUpload, sniffImage } from '../src/photos/upload.js';
import { toPhoto } from '../src/photos/format.js';
import { metaColumns, photoEditSchema, photoMetaSchema } from '../src/photos/meta.js';
import { errorHandler } from '../src/errors.js';

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(20)]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(10)]);

test('sniffImage recognises JPEG, PNG and WebP by their first bytes', () => {
    assert.equal(sniffImage(JPEG).contentType, 'image/jpeg');
    assert.equal(sniffImage(PNG).ext, 'png');
    assert.equal(sniffImage(WEBP).contentType, 'image/webp');
    assert.equal(sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), null);
    assert.equal(sniffImage(Buffer.from('GIF89a......')), null);
    assert.equal(sniffImage(undefined), null);
});

test('toPhoto builds the contract Photo, with camera text from the columns', () => {
    const row = {
        id: 'p1', kind: 'night', created_at: '2026-11-30T20:00:00Z', storage_path: 'spots/s1/p1.jpg',
        camera_model: 'Sony A7 III', focal_length_mm: '20.0', aperture: '1.8', shutter_seconds: '15.000000', iso: 3200,
        caption: 'Looking south over the lake', lens: 'Sigma 14mm F1.8', taken_at: '2026-08-14T23:40:00+00:00',
        users: { id: 'u1', username: 'ahilan' },
    };
    assert.deepEqual(toPhoto(row, 'atlas:1', (p) => `https://x/${p}`), {
        id: 'p1', spotId: 'atlas:1', kind: 'night',
        cameraSettings: 'Sony A7 III · 20mm · f/1.8 · 15s · ISO 3200',
        caption: 'Looking south over the lake', lens: 'Sigma 14mm F1.8', takenAt: '2026-08-14T23:40:00+00:00',
        author: { id: 'u1', username: 'ahilan' }, createdAt: '2026-11-30T20:00:00Z', url: 'https://x/spots/s1/p1.jpg',
    });
    assert.equal(toPhoto({ ...row, users: null, storage_path: null }, 'k', () => 'x').url, null);
});

// A tiny server that only runs readUpload, to check the multipart handling end to end.
async function withServer(fn) {
    const app = express();
    app.post('/up', async (req, res) => {
        await readUpload(req, res);
        res.json({ file: req.file ? { size: req.file.size, type: req.file.mimetype } : null, body: req.body ?? {} });
    });
    app.use(errorHandler);
    const server = app.listen(0);
    try { await fn(`http://localhost:${server.address().port}/up`); } finally { server.close(); }
}

test('readUpload reads the file and the text fields', async () => {
    await withServer(async (url) => {
        const form = new FormData();
        form.set('file', new Blob([JPEG], { type: 'image/jpeg' }), 'a.jpg');
        form.set('kind', 'night');
        form.set('cameraSettings', 'f/2 · ISO 800');
        const res = await fetch(url, { method: 'POST', body: form });
        assert.deepEqual(await res.json(), { file: { size: JPEG.length, type: 'image/jpeg' }, body: { kind: 'night', cameraSettings: 'f/2 · ISO 800' } });
    });
});

test('readUpload: no file, a JSON body, or the wrong field name', async () => {
    await withServer(async (url) => {
        const json = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
        assert.equal((await json.json()).file, null);

        const wrong = new FormData();
        wrong.set('photo', new Blob([JPEG]), 'a.jpg');
        const res = await fetch(url, { method: 'POST', body: wrong });
        assert.equal(res.status, 422);
        assert.ok((await res.json()).error.fields.file);
    });
});

test('readUpload rejects a file over 10 MB with a 422 on the file field', async () => {
    await withServer(async (url) => {
        const form = new FormData();
        form.set('file', new Blob([Buffer.alloc(10 * 1024 * 1024 + 1)]), 'big.jpg');
        const res = await fetch(url, { method: 'POST', body: form });
        assert.equal(res.status, 422);
        assert.match((await res.json()).error.fields.file, /10 MB/);
    });
});

// Protects: a photo's caption, lens and capture time are checked and stored in the 001 columns.
test('photoMetaSchema trims the caption and lens, and keeps a capture time that is not in the future', () => {
    const meta = photoMetaSchema.parse({ caption: '  The gate at dusk ', lens: '', takenAt: '2026-08-14T23:40:00' });
    assert.deepEqual(metaColumns(meta), { caption: 'The gate at dusk', lens: null, taken_at: '2026-08-14T23:40:00' });
    assert.deepEqual(metaColumns(photoMetaSchema.parse({})), { caption: null, lens: null, taken_at: null });
    const bad = photoMetaSchema.safeParse({ caption: 'x'.repeat(281), takenAt: '2999-01-01T00:00:00Z' });
    assert.deepEqual(bad.error.issues.map((i) => i.path[0]).sort(), ['caption', 'takenAt']);
    assert.equal(photoMetaSchema.safeParse({ takenAt: 'last night' }).success, false);
});

test('photoEditSchema: every field optional, kind must be night or daytime', () => {
    assert.deepEqual(photoEditSchema.parse({}), {});
    assert.deepEqual(photoEditSchema.parse({ caption: '' }), { caption: null });
    assert.equal(photoEditSchema.safeParse({ kind: 'dusk' }).success, false);
});
