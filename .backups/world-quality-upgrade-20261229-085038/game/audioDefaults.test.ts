import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_AUDIO_SETTINGS, shouldStartBackgroundMusic, soundEngine } from './audio';

test('background music defaults to OFF while SFX and ambient world sounds remain ON', () => {
  assert.equal(DEFAULT_AUDIO_SETTINGS.muted, false);
  assert.equal(DEFAULT_AUDIO_SETTINGS.musicEnabled, false);
  assert.ok(DEFAULT_AUDIO_SETTINGS.sfx > 0);
  assert.ok(DEFAULT_AUDIO_SETTINGS.ambience > 0);
  assert.equal(shouldStartBackgroundMusic(DEFAULT_AUDIO_SETTINGS), false);
});

test('shouldStartBackgroundMusic only returns true when unmuted, enabled, and volume > 0.01', () => {
  assert.equal(
    shouldStartBackgroundMusic({ ...DEFAULT_AUDIO_SETTINGS, musicEnabled: true, music: 0.3 }),
    true
  );
  assert.equal(
    shouldStartBackgroundMusic({
      ...DEFAULT_AUDIO_SETTINGS,
      musicEnabled: true,
      muted: true,
      music: 0.3,
    }),
    false
  );
  assert.equal(
    shouldStartBackgroundMusic({
      ...DEFAULT_AUDIO_SETTINGS,
      musicEnabled: true,
      music: 0.0,
    }),
    false
  );
});

test('new tactile SFX methods and footstep surface hints execute safely headless', () => {
  assert.doesNotThrow(() => {
    soundEngine.playPickupPop();
    soundEngine.playConsumeFood();
    soundEngine.playPotion();
    soundEngine.playPaperRustle();
    soundEngine.playConfirmThump();
    soundEngine.playUiClick();
    soundEngine.playError();
    soundEngine.playChestOpen();
    soundEngine.playDoorCreak();
    soundEngine.playQuest('accept');
    soundEngine.playQuest('complete');
    soundEngine.playFootstep('grass', false, 'plate', true, 0, 0, true, 'snow');
    soundEngine.playFootstep('cobble', true, 'leather', false, 0, 0, true, 'water');
    soundEngine.playFootstep('cobble', false, 'cloth', false, 0, 0, true);
  });
  const dbg = soundEngine.getDebugState();
  assert.equal(dbg.settings.musicEnabled, DEFAULT_AUDIO_SETTINGS.musicEnabled);
  assert.equal(dbg.settings.muted, DEFAULT_AUDIO_SETTINGS.muted);
});

