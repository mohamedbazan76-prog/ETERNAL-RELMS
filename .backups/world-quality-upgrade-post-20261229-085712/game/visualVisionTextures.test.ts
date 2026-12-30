import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as THREE from 'three';
import {
  applyVisualVisionSurfaceToMat,
  disposeVisualVisionTextures,
  getVisualVisionTextureSet,
  type VisualVisionSurfaceId,
} from './visualVisionTextures.ts';

describe('Visual Vision Procedural PBR Textures', () => {
  it('safely falls back without throwing in headless Node environments', () => {
    const surfaces: VisualVisionSurfaceId[] = [
      'scale',
      'stone_rune',
      'hieroglyph',
      'ice_frost',
      'magma_vein',
      'fabric_weave',
      'bone_carved',
      'wet_cobble',
    ];
    for (const s of surfaces) {
      const res = getVisualVisionTextureSet(s);
      // In Node (no document), returns null cleanly without throwing
      assert.equal(res, null);
    }
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    assert.doesNotThrow(() => applyVisualVisionSurfaceToMat(mat, 'stone_rune'));
    assert.doesNotThrow(() => disposeVisualVisionTextures());
    mat.dispose();
  });
});
