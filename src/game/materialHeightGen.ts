export interface SobelPbrBytesResult {
  normalBytes: Uint8ClampedArray;
  roughnessBytes: Uint8ClampedArray;
}

/**
 * Pure vectorized 3x3 Sobel normal + calibrated roughness byte generator
 * operating directly on an RGBA height buffer (reads Red channel every 4 bytes).
 * Produces periodic wrapping across edges without closure allocations or modulo division per pixel.
 */
export function computeSobelNormalAndRoughnessBytes(
  srcRgba: Uint8ClampedArray,
  width: number,
  height: number,
  normalStrength: number,
  baseRoughness: number,
  roughnessRange: number,
  invertRoughness = false
): SobelPbrBytesResult {
  const pixelCount = width * height;
  const normalBytes = new Uint8ClampedArray(pixelCount * 4);
  const roughnessBytes = new Uint8ClampedArray(pixelCount * 4);

  if (width <= 0 || height <= 0) {
    return { normalBytes, roughnessBytes };
  }

  const inv255 = 1 / 255;
  const gradScale = normalStrength * inv255;
  const roughBias = baseRoughness;
  const wMinus1 = width - 1;
  const hMinus1 = height - 1;

  for (let y = 0; y < height; y++) {
    const yUp = (y === 0 ? hMinus1 : y - 1) * width;
    const yMid = y * width;
    const yDn = (y === hMinus1 ? 0 : y + 1) * width;

    for (let x = 0; x < width; x++) {
      const xL = x === 0 ? wMinus1 : x - 1;
      const xR = x === wMinus1 ? 0 : x + 1;

      const tl = srcRgba[(yUp + xL) << 2];
      const t = srcRgba[(yUp + x) << 2];
      const tr = srcRgba[(yUp + xR) << 2];
      const l = srcRgba[(yMid + xL) << 2];
      const cByte = srcRgba[(yMid + x) << 2];
      const r = srcRgba[(yMid + xR) << 2];
      const bl = srcRgba[(yDn + xL) << 2];
      const b = srcRgba[(yDn + x) << 2];
      const br = srcRgba[(yDn + xR) << 2];

      const dx = tr + (r << 1) + br - (tl + (l << 1) + bl);
      const dy = bl + (b << 1) + br - (tl + (t << 1) + tr);

      let nx = -dx * gradScale;
      let ny = dy * gradScale;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      nx *= invLen;
      ny *= invLen;
      const nz = invLen;

      const idx = (yMid + x) << 2;
      normalBytes[idx] = (nx * 0.5 + 0.5) * 255 + 0.5;
      normalBytes[idx + 1] = (ny * 0.5 + 0.5) * 255 + 0.5;
      normalBytes[idx + 2] = (nz * 0.5 + 0.5) * 255 + 0.5;
      normalBytes[idx + 3] = 255;

      const cNorm = cByte * inv255;
      const hc = invertRoughness ? cNorm - 0.5 : 0.5 - cNorm;
      let rv = roughBias + hc * roughnessRange;
      if (rv < 0.08) rv = 0.08;
      else if (rv > 1.0) rv = 1.0;
      const rByte = (rv * 255 + 0.5) | 0;
      roughnessBytes[idx] = rByte;
      roughnessBytes[idx + 1] = rByte;
      roughnessBytes[idx + 2] = rByte;
      roughnessBytes[idx + 3] = 255;
    }
  }

  return { normalBytes, roughnessBytes };
}

/**
 * Pure vectorized periodic cavity / crevice Ambient Occlusion (AO) generator
 * from an RGBA height buffer (reads Red channel every 4 bytes).
 * Compares each texel against two concentric neighbor rings (r=2 and r=5)
 * so recessed mortar beds, cracks, and pits receive physically plausible darkening
 * while raised stone/metal faces stay cleanly lit (255).
 */
export function computeHeightAmbientOcclusionBytes(
  srcRgba: Uint8ClampedArray,
  width: number,
  height: number,
  strength = 0.72,
  minAo = 0.36
): Uint8ClampedArray {
  const pixelCount = width * height;
  const aoBytes = new Uint8ClampedArray(pixelCount * 4);
  if (width <= 0 || height <= 0) {
    return aoBytes;
  }

  const inv255 = 1 / 255;
  const inv8 = 1 / 8;
  const clampedMin = Math.max(0.05, Math.min(0.95, minAo));
  const safeStrength = Math.max(0, strength);

  const wrap = (v: number, size: number) => {
    let m = v;
    while (m < 0) m += size;
    while (m >= size) m -= size;
    return m;
  };

  for (let y = 0; y < height; y++) {
    const yMid = y * width;
    const yN2 = wrap(y - 2, height) * width;
    const yS2 = wrap(y + 2, height) * width;
    const yN5 = wrap(y - 5, height) * width;
    const yS5 = wrap(y + 5, height) * width;

    for (let x = 0; x < width; x++) {
      const idx = (yMid + x) << 2;
      const c = srcRgba[idx];

      const xW2 = wrap(x - 2, width);
      const xE2 = wrap(x + 2, width);
      const xW5 = wrap(x - 5, width);
      const xE5 = wrap(x + 5, width);

      // Local ring average (r=2, 4 cardinals) + wide ring (r=5, 4 diagonals)
      const nearSum =
        srcRgba[(yN2 + x) << 2] +
        srcRgba[(yS2 + x) << 2] +
        srcRgba[(yMid + xW2) << 2] +
        srcRgba[(yMid + xE2) << 2];
      const farSum =
        srcRgba[(yN5 + xW5) << 2] +
        srcRgba[(yN5 + xE5) << 2] +
        srcRgba[(yS5 + xW5) << 2] +
        srcRgba[(yS5 + xE5) << 2];

      const neighborAvg = (nearSum * 1.15 + farSum * 0.85) * inv8;
      // Only occlude when surroundings sit higher than this texel (cavity/crevice)
      const occ = neighborAvg > c ? (neighborAvg - c) * inv255 * safeStrength * 2.2 : 0;
      let ao = 1.0 - occ;
      if (ao < clampedMin) ao = clampedMin;
      else if (ao > 1.0) ao = 1.0;

      // Subtle global depth anchoring from normalized height for mortar contrast
      const heightFloor = 0.84 + 0.16 * (c * inv255);
      ao *= heightFloor;
      if (ao < clampedMin) ao = clampedMin;
      const byte = (ao * 255 + 0.5) | 0;
      aoBytes[idx] = byte;
      aoBytes[idx + 1] = byte;
      aoBytes[idx + 2] = byte;
      aoBytes[idx + 3] = 255;
    }
  }

  return aoBytes;
}

const MAX_AO_CACHE_ENTRIES = 64;
const _aoByteCache = new Map<string, Uint8ClampedArray>();
let _aoCacheHits = 0;
let _aoCacheMisses = 0;

/**
 * Fast sampled FNV-1a cache key over heightmap red-channel bytes + dimensions + parameters.
 * Zero extra buffer allocations and bounded ~256 samples.
 */
export function computeHeightCacheKey(
  srcRgba: Uint8ClampedArray,
  width: number,
  height: number,
  strength = 0.72,
  minAo = 0.36
): string {
  const len = srcRgba.length;
  const stride = Math.max(4, Math.floor(len / 256) & ~3);
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < len; i += stride) {
    hash ^= srcRgba[i];
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return `${width}x${height}|${len}|${strength.toFixed(3)}|${minAo.toFixed(3)}|${hash.toString(16)}`;
}

/**
 * Cached wrapper around computeHeightAmbientOcclusionBytes so identical heightmaps
 * reuse computed crevice AO bytes instead of re-running the 2-ring neighborhood loop.
 */
export function getOrComputeHeightAoBytes(
  srcRgba: Uint8ClampedArray,
  width: number,
  height: number,
  strength = 0.72,
  minAo = 0.36
): Uint8ClampedArray {
  if (width <= 0 || height <= 0) {
    return new Uint8ClampedArray(0);
  }
  const key = computeHeightCacheKey(srcRgba, width, height, strength, minAo);
  const existing = _aoByteCache.get(key);
  if (existing) {
    _aoCacheHits++;
    return existing;
  }
  _aoCacheMisses++;
  const computed = computeHeightAmbientOcclusionBytes(srcRgba, width, height, strength, minAo);
  if (_aoByteCache.size >= MAX_AO_CACHE_ENTRIES) {
    const oldestKey = _aoByteCache.keys().next().value;
    if (oldestKey !== undefined) _aoByteCache.delete(oldestKey);
  }
  _aoByteCache.set(key, computed);
  return computed;
}

export function getAoByteCacheStats(): { size: number; hits: number; misses: number } {
  return { size: _aoByteCache.size, hits: _aoCacheHits, misses: _aoCacheMisses };
}

export function clearAoByteCache(): void {
  _aoByteCache.clear();
  _aoCacheHits = 0;
  _aoCacheMisses = 0;
}

