const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const resenc = require('../src/assets/resenc.cjs');
const { createVirtualMapAssets, resAssetFileName } = require('../src/world/virtual-map-assets.cjs');

const ROOT = path.resolve(__dirname, '../..');
const MISSES_FILE = path.join(ROOT, 'resolved-data/cdn-runtime-misses.json');

function xorDecodeTse(buf) {
  const out = Buffer.from(buf);
  for (let g = 0; g < out.length; g += 336) {
    const end = Math.min(g + 39, out.length);
    for (let i = g; i < end; i++) out[i] ^= 121;
  }
  return out;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });
}

test('Phase 19: Every kind="miss" path in cdn-runtime-misses.json resolves to a valid virtual asset (0 remaining 404s)', () => {
  const misses = JSON.parse(fs.readFileSync(MISSES_FILE, 'utf8'));
  const missPaths = Object.entries(misses.paths || {})
    .filter(([, meta]) => meta.kind === 'miss')
    .map(([p]) => p);
  assert.ok(missPaths.includes('res/data/avatar/effect/eid1.tse'));
  assert.ok(missPaths.includes('rese/1/70/cd76d8402a9219b087f6040176d64b.vres'));

  const vma = createVirtualMapAssets({ scenes: new Map(), extraMapSpecs: [] });
  assert.equal(
    resAssetFileName(vma.key, 'data/avatar/effect/eid1.tse'),
    'rese/1/70/cd76d8402a9219b087f6040176d64b.vres',
    'missing .vres hash matches data/avatar/effect/eid1.tse',
  );

  for (const rel of missPaths) {
    const hit = vma.serve(rel, null);
    assert.ok(hit && hit.data && hit.data.length > 500, `unresolved CDN miss path: ${rel}`);
    assert.ok(hit.etag, `missing ETag for ${rel}`);
  }

  // Raw eid1.tse must XOR-decode into a valid CWS SWF containing <r> XML frame metadata
  const rawHit = vma.serve('res/data/avatar/effect/eid1.tse', null);
  const rawSwf = xorDecodeTse(rawHit.data);
  assert.equal(rawSwf.subarray(0, 3).toString('ascii'), 'CWS', 'raw eid1.tse must be CWS SWF after XOR');
  const rawBody = zlib.inflateSync(rawSwf.subarray(8)).toString('utf8');
  assert.match(rawBody, /<r>\s*<s k="stand"/, 'decoded eid1.tse carries valid <r> stand frame XML');

  // Encrypted .vres eid1.tse must decrypt cleanly to the exact same valid TSE bytes
  const vresHit = vma.serve('rese/1/70/cd76d8402a9219b087f6040176d64b.vres', null);
  const { plain } = resenc.decrypt(vma.key, vresHit.data);
  assert.deepEqual(plain, rawHit.data, 'encrypted eid1 .vres decrypts byte-for-byte to raw eid1.tse');
});

test('Phase 19: Live HTTP OFFLINE=1 serves eid1.tse (raw & .vres), ico2166.png with 200 OK + ETag 304 and handles clientError safely', { timeout: 30000 }, async () => {
  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'vlcm-phase19-'));
  const port = await freePort();
  const child = spawn(process.execPath, ['server/index.cjs'], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      STATE_FILE: path.join(tmpDir, 'state.json'),
      ADMIN_LOCAL: '1',
      OPEN_LOGIN: '1',
      MYSQL_URL: '',
      REDIS_URL: '',
      OFFLINE: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    for (let i = 0; i < 60; i++) {
      try {
        const r = await fetch(`http://127.0.0.1:${port}/healthz`);
        if (r.ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 120));
    }

    for (const urlPath of [
      '/cdn/res/data/avatar/effect/eid1.tse',
      '/cdn/rese/1/70/cd76d8402a9219b087f6040176d64b.vres',
      '/cdn/res/data/ico_big/ico2166.png',
    ]) {
      const res = await fetch(`http://127.0.0.1:${port}${urlPath}`);
      assert.equal(res.status, 200, `expected 200 OK for ${urlPath}`);
      const etag = res.headers.get('etag');
      assert.ok(etag, `missing ETag for ${urlPath}`);
      const cached = await fetch(`http://127.0.0.1:${port}${urlPath}`, {
        headers: { 'If-None-Match': etag },
      });
      assert.equal(cached.status, 304, `expected 304 Not Modified for ${urlPath}`);
    }

    const emptyErr = await fetch(`http://127.0.0.1:${port}/lapi/debug/client-error`, {
      method: 'POST',
      body: '   ',
    });
    assert.equal(emptyErr.status, 204);
    const badMethod = await fetch(`http://127.0.0.1:${port}/lapi/debug/client-error`, {
      method: 'GET',
    });
    assert.equal(badMethod.status, 405);
  } finally {
    if (child.exitCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
    await fsp.rm(tmpDir, { recursive: true, force: true });
  }
});
