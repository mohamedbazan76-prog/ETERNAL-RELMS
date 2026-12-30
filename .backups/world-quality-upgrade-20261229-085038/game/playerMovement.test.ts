import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIXED_MOVE_DT,
  createPlayerMovementState,
  reconcileServerClickPath,
  stepCameraElevationY,
  stepPlayerMovementFrame,
} from './playerMovement';

const openWorld = () => true;

test('stepPlayerMovementFrame starts moving immediately on frame 0 and accelerates smoothly', () => {
  const s = createPlayerMovementState(0, 0, 0);
  const res = stepPlayerMovementFrame(
    s,
    {
      dtSec: FIXED_MOVE_DT,
      nowMs: 1000,
      maxSpeed: 7.8,
      manualActive: true,
      manualDirX: 0,
      manualDirZ: -1,
      manualMag: 1,
      clickPath: [],
      minX: -500,
      maxX: 500,
      minZ: -500,
      maxZ: 500,
    },
    openWorld
  );
  assert.equal(res.movedThisFrame, true);
  assert.ok(s.z < -0.04, `Expected instant forward step on frame 0, got z=${s.z}`);
  assert.ok(Math.abs(s.vz) < 7.8, 'Should smoothly ramp speed up rather than instant max on tick 1');
});

test('fixed timestep movement distance is invariant between 30 FPS and 120 FPS', () => {
  const runAtFps = (fps: number) => {
    const s = createPlayerMovementState(0, 0, 0);
    const dt = 1 / fps;
    const steps = Math.round(1.5 * fps);
    for (let i = 0; i < steps; i++) {
      stepPlayerMovementFrame(
        s,
        {
          dtSec: dt,
          nowMs: 1000 + i * dt * 1000,
          maxSpeed: 7.8,
          manualActive: true,
          manualDirX: 1,
          manualDirZ: 0,
          manualMag: 1,
          clickPath: [],
          minX: -500,
          maxX: 500,
          minZ: -500,
          maxZ: 500,
        },
        openWorld
      );
    }
    return s.x;
  };

  const dist30 = runAtFps(30);
  const dist60 = runAtFps(60);
  const dist120 = runAtFps(120);
  assert.ok(Math.abs(dist30 - dist60) < 0.05, `30fps=${dist30} vs 60fps=${dist60}`);
  assert.ok(Math.abs(dist120 - dist60) < 0.05, `120fps=${dist120} vs 60fps=${dist60}`);
  assert.ok(dist60 > 10.5 && dist60 <= 7.8 * 1.5 + 0.05);
});

test('keyboard and click-to-walk share identical speed, acceleration, and smooth turns', () => {
  const sKey = createPlayerMovementState(0, 0, 0);
  const sClick = createPlayerMovementState(0, 0, 0);
  const clickPath = [{ x: 12, z: 0 }];

  for (let i = 0; i < 60; i++) {
    const nowMs = 1000 + i * (1000 / 60);
    stepPlayerMovementFrame(
      sKey,
      {
        dtSec: FIXED_MOVE_DT,
        nowMs,
        maxSpeed: 7.8,
        manualActive: true,
        manualDirX: 1,
        manualDirZ: 0,
        manualMag: 1,
        clickPath: [],
        minX: -500,
        maxX: 500,
        minZ: -500,
        maxZ: 500,
      },
      openWorld
    );
    stepPlayerMovementFrame(
      sClick,
      {
        dtSec: FIXED_MOVE_DT,
        nowMs,
        maxSpeed: 7.8,
        manualActive: false,
        manualDirX: 0,
        manualDirZ: 0,
        manualMag: 0,
        clickPath,
        minX: -500,
        maxX: 500,
        minZ: -500,
        maxZ: 500,
      },
      openWorld
    );
  }

  assert.ok(Math.abs(sKey.x - sClick.x) < 0.02, `key=${sKey.x}, click=${sClick.x}`);
  assert.ok(Math.abs(sKey.rotY - sClick.rotY) < 0.01);
});

test('stopping produces zero pullback against slightly stale or matching server snapshots', () => {
  const s = createPlayerMovementState(0, 0, 0);
  let nowMs = 1000;
  for (let i = 0; i < 30; i++) {
    nowMs += 16.6667;
    stepPlayerMovementFrame(
      s,
      {
        dtSec: FIXED_MOVE_DT,
        nowMs,
        maxSpeed: 7.8,
        manualActive: true,
        manualDirX: 0,
        manualDirZ: -1,
        manualMag: 1,
        clickPath: [],
        minX: -500,
        maxX: 500,
        minZ: -500,
        maxZ: 500,
      },
      openWorld
    );
  }
  const releaseZ = s.z;
  // Let smooth stop tail finish while an older server packet lags by 0.65m
  for (let i = 0; i < 20; i++) {
    nowMs += 16.6667;
    stepPlayerMovementFrame(
      s,
      {
        dtSec: FIXED_MOVE_DT,
        nowMs,
        maxSpeed: 7.8,
        manualActive: false,
        manualDirX: 0,
        manualDirZ: 0,
        manualMag: 0,
        clickPath: [],
        minX: -500,
        maxX: 500,
        minZ: -500,
        maxZ: 500,
        serverPos: {
          x: 0,
          z: releaseZ + 0.65,
          rotY: Math.PI,
          moving: false,
          snapshotAtMs: nowMs - 250,
        },
      },
      openWorld
    );
  }
  // Should only step smoothly forward during decel tail and NEVER snap backward toward +0.65
  assert.ok(s.z <= releaseZ, `Expected no backward pullback: releaseZ=${releaseZ}, now=${s.z}`);
});

test('reconcileServerClickPath skips already-traversed leading waypoints', () => {
  const reconciled = reconcileServerClickPath(2.1, 0, [
    { x: 0, z: 0 },
    { x: 1.8, z: 0 },
    { x: 4, z: 0 },
    { x: 6, z: 0 },
  ]);
  assert.deepEqual(reconciled, [
    { x: 4, z: 0 },
    { x: 6, z: 0 },
  ]);
});

test('stepCameraElevationY smoothly eases across 4m stair floor drops and snaps only long teleports', () => {
  const y1 = stepCameraElevationY(1.15, -2.85, 1.5, 0.016);
  assert.ok(y1 < 1.15 && y1 > 0.4, `Expected gradual smooth stair drop, got ${y1}`);
  const yTeleport = stepCameraElevationY(1.15, -2.85, 45, 0.016);
  assert.equal(yTeleport, -2.85);
});

test('high-latency jitter does not rubber-band predicted player backwards mid-stride', () => {
  const s = createPlayerMovementState(10, 0, 0);
  s.vx = 7.8;
  const startX = s.x;
  // Server snapshot lags by 2.4m (normal lead at 300ms RTT + 180ms jitter)
  stepPlayerMovementFrame(
    s,
    {
      dtSec: FIXED_MOVE_DT,
      nowMs: 2000,
      maxSpeed: 7.8,
      manualActive: true,
      manualDirX: 1,
      manualDirZ: 0,
      manualMag: 1,
      clickPath: [],
      minX: -500,
      maxX: 500,
      minZ: -500,
      maxZ: 500,
      pingMs: 300,
      jitterMs: 180,
      serverPos: {
        x: startX - 2.4,
        z: 0,
        rotY: Math.PI / 2,
        moving: true,
        snapshotAtMs: 1700,
      },
    },
    openWorld
  );
  // Should continue forward smoothly without being pulled backward by the trailing snapshot
  assert.ok(s.x > startX + 0.1, `Expected smooth forward progress, got start=${startX}, now=${s.x}`);

  // Still softly pulls back when truly desynced beyond the adaptive deadband (e.g. blocked wall 6m away)
  const sDesync = createPlayerMovementState(10, 0, 0);
  sDesync.vx = 7.8;
  stepPlayerMovementFrame(
    sDesync,
    {
      dtSec: FIXED_MOVE_DT,
      nowMs: 2000,
      maxSpeed: 7.8,
      manualActive: true,
      manualDirX: 1,
      manualDirZ: 0,
      manualMag: 1,
      clickPath: [],
      minX: -500,
      maxX: 500,
      minZ: -500,
      maxZ: 500,
      pingMs: 300,
      jitterMs: 180,
      serverPos: {
        x: 4,
        z: 0,
        rotY: Math.PI / 2,
        moving: true,
        snapshotAtMs: 1950,
      },
    },
    openWorld
  );
  assert.ok(sDesync.x < 10.1, `Expected gentle reconciliation pull toward wall, got x=${sDesync.x}`);
});

test('sub-step render coordinates interpolate smoothly across non-60Hz frame intervals', () => {
  const s = createPlayerMovementState(0, 0, 0);
  // Step at ~40 FPS (25ms): 1 substep (16.67ms) + 8.33ms remainder
  stepPlayerMovementFrame(
    s,
    {
      dtSec: 0.025,
      nowMs: 1000,
      maxSpeed: 7.8,
      manualActive: true,
      manualDirX: 1,
      manualDirZ: 0,
      manualMag: 1,
      clickPath: [],
      minX: -500,
      maxX: 500,
      minZ: -500,
      maxZ: 500,
    },
    openWorld
  );
  assert.ok(s.renderX >= s.prevX && s.renderX <= s.x, `Expected renderX in [${s.prevX}, ${s.x}], got ${s.renderX}`);
});


