// Exercise the same compressed and expanded tile representations served to the app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { sampleAtlas } from '../../skywindow-map/skywindow_data/sample-atlas.mjs';

test('samples signed deltas at the submitted cell and retries temporary failures', async (t) => {
  const delta = new Int8Array(600 * 600 + 1);
  delta[0] = 1;
  delta[1] = -10;
  delta[601] = -100;
  delta[602] = 10;
  let requests = 0;
  const fetch = t.mock.method(globalThis, 'fetch', async url => {
    assert.match(url, /binary_tile_1_1\.dat\.gz$/);
    requests++;
    return requests === 1 ? new Response(null, { status: 503 }) : new Response(gzipSync(delta));
  });
  assert.equal(await sampleAtlas(-64.99, -179.99), null);
  assert.equal(await sampleAtlas(-64.99, -179.99), 2);
  assert.equal(await sampleAtlas(-65, 180), 3);
  assert.equal(fetch.mock.callCount(), 2);
  assert.equal(await sampleAtlas(75, 0), null);
});

test('uses raw HTTP-decoded tiles and preserves no-data cells', async (t) => {
  const delta = new Int8Array(600 * 600 + 1);
  delta[1] = -1;
  t.mock.method(globalThis, 'fetch', async () => new Response(delta));
  assert.equal(await sampleAtlas(0, 0), null);
});
