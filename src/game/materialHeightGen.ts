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
