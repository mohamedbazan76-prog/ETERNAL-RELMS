import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSobelNormalAndRoughnessBytes } from './materialHeightGen';

test('computeSobelNormalAndRoughnessBytes produces accurate periodic Sobel normals and roughness', () => {
  const w = 16;
  const h = 16;
  const src = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const val = Math.round(127.5 + 60 * Math.sin((x / w) * Math.PI * 2) * Math.cos((y / h) * Math.PI * 2));
      src[idx] = val;
      src[idx + 1] = val;
      src[idx + 2] = val;
      src[idx + 3] = 255;
    }
  }

  const out = computeSobelNormalAndRoughnessBytes(src, w, h, 2.1, 0.85, 0.26, false);

  // Compare against reference scalar implementation on every pixel
  const sampleH = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] * (1 / 255);
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const c = sampleH(x, y);
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);
      const dx = tr + 2 * r + br - (tl + 2 * l + bl);
      const dy = bl + 2 * b + br - (tl + 2 * t + tr);
      let nx = -dx * 2.1;
      let ny = dy * 2.1;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;
      const idx = (y * w + x) * 4;
      const expNx = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
      const expNy = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
      const expNz = Math.max(0, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
      const expR = Math.round(Math.max(0.08, Math.min(1.0, 0.85 + (0.5 - c) * 0.26)) * 255);

      assert.ok(Math.abs(out.normalBytes[idx] - expNx) <= 1, `nx diff at (${x},${y})`);
      assert.ok(Math.abs(out.normalBytes[idx + 1] - expNy) <= 1, `ny diff at (${x},${y})`);
      assert.ok(Math.abs(out.normalBytes[idx + 2] - expNz) <= 1, `nz diff at (${x},${y})`);
      assert.equal(out.normalBytes[idx + 3], 255);
      assert.ok(Math.abs(out.roughnessBytes[idx] - expR) <= 1, `r diff at (${x},${y})`);
      assert.equal(out.roughnessBytes[idx + 3], 255);
    }
  }
});

test('computeHeightAmbientOcclusionBytes darkens recessed cavities while keeping flat/raised surfaces bright', async () => {
  const { computeHeightAmbientOcclusionBytes } = await import('./materialHeightGen');
  const w = 16;
  const h = 16;
  const src = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      // Deep mortar seam at x=8, raised flat stone everywhere else
      const val = x === 8 ? 20 : 210;
      src[idx] = val;
      src[idx + 1] = val;
      src[idx + 2] = val;
      src[idx + 3] = 255;
    }
  }

  const ao = computeHeightAmbientOcclusionBytes(src, w, h, 0.85, 0.35);
  const seamIdx = (8 * w + 8) * 4;
  const faceIdx = (8 * w + 2) * 4;
  assert.ok(ao[seamIdx] < 160, `Expected deep seam AO < 160, got ${ao[seamIdx]}`);
  assert.ok(ao[faceIdx] > 235, `Expected raised flat face AO > 235, got ${ao[faceIdx]}`);
  assert.equal(ao[seamIdx + 3], 255);
  assert.equal(ao[faceIdx + 3], 255);
});

test('getOrComputeHeightAoBytes caches identical height inputs, differentiates params, and clears cleanly', async () => {
  const {
    clearAoByteCache,
    computeHeightAmbientOcclusionBytes,
    computeHeightCacheKey,
    getAoByteCacheStats,
    getOrComputeHeightAoBytes,
  } = await import('./materialHeightGen');

  clearAoByteCache();
  assert.deepEqual(getAoByteCacheStats(), { size: 0, hits: 0, misses: 0 });

  const w = 16;
  const h = 16;
  const src = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const val = x === 6 || y === 6 ? 28 : 205;
      src[idx] = val;
      src[idx + 1] = val;
      src[idx + 2] = val;
      src[idx + 3] = 255;
    }
  }

  const keyA = computeHeightCacheKey(src, w, h, 0.72, 0.36);
  const keyB = computeHeightCacheKey(src, w, h, 0.72, 0.36);
  const keyDifferentStrength = computeHeightCacheKey(src, w, h, 0.9, 0.36);
  assert.equal(keyA, keyB);
  assert.notEqual(keyA, keyDifferentStrength);

  const first = getOrComputeHeightAoBytes(src, w, h, 0.72, 0.36);
  const direct = computeHeightAmbientOcclusionBytes(src, w, h, 0.72, 0.36);
  assert.deepEqual(first, direct);
  assert.deepEqual(getAoByteCacheStats(), { size: 1, hits: 0, misses: 1 });

  const second = getOrComputeHeightAoBytes(src, w, h, 0.72, 0.36);
  assert.equal(second, first, 'Expected cache hit to return the reused AO byte buffer');
  assert.deepEqual(getAoByteCacheStats(), { size: 1, hits: 1, misses: 1 });

  const third = getOrComputeHeightAoBytes(src, w, h, 0.9, 0.36);
  assert.notEqual(third, first);
  assert.deepEqual(getAoByteCacheStats(), { size: 2, hits: 1, misses: 2 });

  // Bounded eviction check: exceeding max cache entries (64) keeps size bounded
  for (let i = 0; i < 70; i++) {
    const tmp = new Uint8ClampedArray(w * h * 4);
    tmp.fill(100 + (i % 120));
    getOrComputeHeightAoBytes(tmp, w, h, 0.72, 0.36);
  }
  assert.ok(getAoByteCacheStats().size <= 64, `Expected cache size <= 64, got ${getAoByteCacheStats().size}`);

  clearAoByteCache();
  assert.deepEqual(getAoByteCacheStats(), { size: 0, hits: 0, misses: 0 });
});
