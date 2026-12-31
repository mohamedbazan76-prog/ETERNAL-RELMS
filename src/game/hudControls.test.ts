import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('bottom-right gameplay HUD removes unused Move button while keeping Stand, Auto, FPS, Next, and VirtualJoystick', () => {
  const appSrc = fs.readFileSync('src/App.tsx', 'utf8');

  // Unused Move HUD button and its dead UI states are removed
  assert.equal(appSrc.includes('move-place-mode-btn'), false);
  assert.equal(appSrc.includes('>Move<'), false);
  assert.equal(appSrc.includes('movePlaceMode'), false);
  assert.equal(appSrc.includes('movePlaceSelectedBagId'), false);

  // Required HUD controls remain intact inside hudBottomSpellControlsElement
  assert.match(appSrc, /chaseMode === 'follow' \? 'Follow' : 'Stand'/);
  assert.match(appSrc, /<span className="hidden sm:inline">Auto<\/span>/);
  assert.match(appSrc, /data-testid="hud-perf-toggle-btn"/);
  assert.match(appSrc, /<span>FPS<\/span>/);
  assert.match(appSrc, /data-testid="target-next-btn"/);
  assert.match(appSrc, /<span>Next<\/span>/);

  // Existing virtual joystick stays preserved
  assert.match(appSrc, /<VirtualJoystick/);
  assert.match(appSrc, /testId="hud-joystick"/);
});
