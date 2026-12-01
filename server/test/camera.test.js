// npm test  (no database needed)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCameraSettings } from '../src/photos/camera.js';
import { cameraSettings } from '../src/spots/format.js';

test('parses the contract example into the photos columns', () => {
    assert.deepEqual(parseCameraSettings('Sony A7 III · 20mm · f/1.8 · 15s · ISO 3200'), {
        camera_model: 'Sony A7 III',
        focal_length_mm: 20,
        aperture: 1.8,
        shutter_seconds: 15,
        iso: 3200,
    });
});

test('fractions of a second and loose spellings', () => {
    const r = parseCameraSettings('Nikon Z6 | 14 mm | f2.8 | 1/250s | iso 800');
    assert.equal(r.camera_model, 'Nikon Z6');
    assert.equal(r.focal_length_mm, 14);
    assert.equal(r.aperture, 2.8);
    assert.equal(r.shutter_seconds, 0.004);
    assert.equal(r.iso, 800);
});

test('empty or missing text gives all nulls; missing parts stay null', () => {
    assert.deepEqual(parseCameraSettings(undefined), parseCameraSettings('  '));
    assert.equal(parseCameraSettings('').camera_model, null);
    const r = parseCameraSettings('f/2 · ISO 1600');
    assert.deepEqual([r.camera_model, r.focal_length_mm, r.aperture, r.shutter_seconds, r.iso], [null, null, 2, null, 1600]);
});

test('round-trips through cameraSettings() in format.js', () => {
    for (const text of [
        'Sony A7 III · 20mm · f/1.8 · 15s · ISO 3200',
        'Canon R6 · 35mm · f/2.8 · 1/250s · ISO 100',
        'f/4 · 30s',
    ]) {
        assert.equal(cameraSettings(parseCameraSettings(text)), text);
    }
});

test('out-of-range values are a 422 on the cameraSettings field', () => {
    for (const text of ['ISO 0', 'f/0', '1/0s', '0mm', 'x'.repeat(201)]) {
        assert.throws(
            () => parseCameraSettings(text),
            (err) => err.status === 422 && 'cameraSettings' in err.fields
        );
    }
});