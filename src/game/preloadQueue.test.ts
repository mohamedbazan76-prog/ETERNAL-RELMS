import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BackgroundPreloadScheduler,
  buildPrioritizedMonsterPreloadList,
} from './preloadQueue';

describe('preloadQueue', () => {
  it('orders Eldoria outskirts before desert/Egypt and deep cave bosses without duplicates', () => {
    const input = [
      'z_unknown_mob',
      'elder_wyrm',
      'mummy',
      'rat',
      'rat',
      'desert_scarab',
      'forest_wolf',
      'a_custom_mob',
    ];
    const ordered = buildPrioritizedMonsterPreloadList(input);

    assert.equal(ordered[0], 'rat');
    assert.equal(ordered[1], 'forest_wolf');
    assert.ok(ordered.indexOf('desert_scarab') < ordered.indexOf('elder_wyrm'));
    assert.ok(ordered.indexOf('mummy') < ordered.indexOf('elder_wyrm'));
    assert.ok(ordered.indexOf('elder_wyrm') < ordered.indexOf('a_custom_mob'));
    assert.ok(ordered.indexOf('a_custom_mob') < ordered.indexOf('z_unknown_mob'));
    assert.equal(new Set(ordered).size, ordered.length);
    assert.equal(ordered.length, 7);
  });

  it('defers background preloading during startup grace, frame spikes, and in-flight shader compiles', () => {
    let clock = 1000;
    const ran: string[] = [];
    const scheduler = new BackgroundPreloadScheduler(['rat', 'forest_wolf', 'mummy'], {
      startupGraceMs: 250,
      maxFrameTimeForWorkMs: 26,
      perFrameBudgetMs: 3.0,
      minIntervalBetweenShaderTasksMs: 20,
    });
    scheduler.reset(['rat', 'forest_wolf', 'mummy'], 1000);

    // Within startup grace
    assert.equal(
      scheduler.step(
        { nowMs: 1100, lastFrameMs: 16, hasInFlightAsync: false },
        (t) => {
          ran.push(t.id);
        },
        () => clock
      ),
      0
    );

    // Previous frame spiked > 26 ms
    assert.equal(
      scheduler.step(
        { nowMs: 1400, lastFrameMs: 35, hasInFlightAsync: false },
        (t) => {
          ran.push(t.id);
        },
        () => clock
      ),
      0
    );

    // Async shader compile currently in flight
    assert.equal(
      scheduler.step(
        { nowMs: 1450, lastFrameMs: 16, hasInFlightAsync: true },
        (t) => {
          ran.push(t.id);
        },
        () => clock
      ),
      0
    );

    // Clean frame processes world_shaders then stops once budget expires
    const count = scheduler.step(
      { nowMs: 1500, lastFrameMs: 16, hasInFlightAsync: false },
      (t) => {
        ran.push(t.id);
        clock += 4.5;
      },
      () => clock
    );
    assert.equal(count, 1);
    assert.deepEqual(ran, ['cave_materials']);

    // Finish remaining tasks when async returns quickly
    for (let i = 0; i < 10 && !scheduler.isDone(); i++) {
      scheduler.step(
        { nowMs: 1600 + i * 30, lastFrameMs: 16, hasInFlightAsync: false },
        (t) => {
          ran.push(t.id);
        },
        () => clock
      );
    }
    assert.equal(scheduler.isDone(), true);
    assert.deepEqual(ran, ['cave_materials', 'rat', 'forest_wolf', 'mummy']);
  });

  it('stops immediately on a frame when a task reports asyncStarted', () => {
    const clock = 500;
    const ran: string[] = [];
    const scheduler = new BackgroundPreloadScheduler(['rat', 'forest_wolf'], {
      startupGraceMs: 0,
      minIntervalBetweenShaderTasksMs: 0,
    });
    scheduler.reset(['rat', 'forest_wolf'], 0);

    const ranCount = scheduler.step(
      { nowMs: 100, lastFrameMs: 14, hasInFlightAsync: false },
      (t) => {
        ran.push(t.id);
        return { asyncStarted: true };
      },
      () => clock
    );
    assert.equal(ranCount, 1);
    assert.deepEqual(ran, ['cave_materials']);
    assert.equal(scheduler.getProgress().completed, 1);
  });
});
