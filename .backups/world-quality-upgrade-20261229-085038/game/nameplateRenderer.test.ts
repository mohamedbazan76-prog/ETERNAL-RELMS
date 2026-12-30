import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HpDrainTracker,
  computeLabelScale,
  drawNameplateOverlay,
  drawVocationBadge,
  resolveEntityNameColor,
  resolveFloaterStacks,
  resolveHealthBarPalette,
  sanitizeNameplateSettings,
  shouldIncludeNameplate,
  solveNameplateLayout,
  type NameplateItem,
  type OverlayFloaterDraw,
} from './nameplateRenderer';

function makeMockCtx(): CanvasRenderingContext2D {
  const noop = () => {};
  return {
    setTransform: noop,
    clearRect: noop,
    save: noop,
    restore: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    bezierCurveTo: noop,
    arc: noop,
    translate: noop,
    rotate: noop,
    fill: noop,
    stroke: noop,
    fillRect: noop,
    strokeText: noop,
    fillText: noop,
    measureText: (txt: string) => ({ width: txt.length * 6.2 }),
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'middle',
    lineJoin: 'round',
    lineCap: 'round',
    miterLimit: 2,
    lineWidth: 1,
    fillStyle: '#fff',
    strokeStyle: '#000',
    shadowColor: 'transparent',
    shadowBlur: 0,
  } as unknown as CanvasRenderingContext2D;
}

function makeCrowd(count: number, viewW: number, viewH: number): NameplateItem[] {
  const items: NameplateItem[] = [];
  for (let i = 0; i < count; i++) {
    const isSelf = i === 0;
    const isBoss = i === 1;
    const isTarget = i === 2;
    const isParty = i === 3 || i === 4;
    const isPlayer = isParty || i === 5;
    const isNpc = i >= 6 && i <= 11;
    const hpRatio = isTarget ? 0.12 : isBoss ? 0.52 : ((i * 37) % 100) / 100;
    const kind = isSelf
      ? 'self'
      : isBoss
      ? 'boss'
      : isPlayer
      ? 'player'
      : isNpc
      ? 'npc'
      : 'monster';
    // Cluster near center to stress-test overlap avoidance
    const angle = i * 2.39996;
    const radius = Math.sqrt(i / count) * Math.min(viewW, viewH) * 0.42;
    items.push({
      id: `ent_${i}`,
      kind,
      name: isSelf
        ? 'HeroSelf'
        : isBoss
        ? 'Pharaoh Akhenor'
        : isNpc
        ? `Guide NPC ${i}`
        : isPlayer
        ? `Knight${i}`
        : `Desert Scarab ${i}`,
      guildTag: isPlayer && !isSelf ? 'SUN' : undefined,
      level: isNpc ? undefined : 50 + (i % 50),
      hpRatio,
      displayHpRatio: Math.min(1, hpRatio + (i % 3 === 0 ? 0.15 : 0)),
      hitFlash: 0,
      isElite: !isBoss && !isPlayer && !isNpc && i % 9 === 0,
      isTarget,
      isHovered: i === 12,
      isPartyMember: isParty,
      skull: i === 5 ? 'red' : 'none',
      respawnProtected: i === 4,
      disconnected: false,
      screenX: viewW * 0.5 + Math.cos(angle) * radius,
      screenY: viewH * 0.5 + Math.sin(angle) * radius,
      camDist: 16 + (i % 15) * 1.6,
      priority: 0,
      scale: 1,
      drawX: 0,
      drawY: 0,
      barW: 44,
      barH: 5,
      fontSize: 11,
      alpha: 1,
      showName: true,
      showLevel: false,
      showBar: true,
    });
  }
  return items;
}

test('health bar colors progress green -> yellow -> orange -> red with low-HP glow', () => {
  const g = resolveHealthBarPalette(0.9);
  const y = resolveHealthBarPalette(0.5);
  const o = resolveHealthBarPalette(0.25);
  const r = resolveHealthBarPalette(0.08);
  const n = resolveHealthBarPalette(1, true);
  assert.equal(g.top, '#4ade80');
  assert.equal(g.isLow, false);
  assert.equal(y.top, '#fde047');
  assert.equal(o.top, '#fb923c');
  assert.equal(o.isLow, true);
  assert.equal(r.top, '#f87171');
  assert.equal(r.isLow, true);
  assert.equal(n.top, '#67e8f9');
});

test('entity name colors distinguish players, self, NPCs, monsters, elites, and bosses', () => {
  const player = resolveEntityNameColor('player');
  const self = resolveEntityNameColor('self');
  const npc = resolveEntityNameColor('npc');
  const monster = resolveEntityNameColor('monster');
  const elite = resolveEntityNameColor('monster', { isElite: true });
  const boss = resolveEntityNameColor('boss');
  assert.equal(player, '#f8fafc');
  assert.equal(npc, '#22d3ee');
  assert.equal(boss, '#fbbf24');
  assert.notEqual(self, player);
  assert.notEqual(self, boss);
  assert.equal(monster, '#fca5a5');
  assert.equal(elite, '#fb923c');
});

test('HpDrainTracker smoothly drains on damage and catches up on heal', () => {
  const tracker = new HpDrainTracker();
  const init = tracker.update('m1', 1.0, 0.016, 1000);
  assert.equal(init.displayRatio, 1.0);
  const hit = tracker.update('m1', 0.4, 0.05, 1050);
  assert.ok(hit.displayRatio > 0.4 && hit.displayRatio < 1.0, 'expected smooth trailing drain');
  assert.ok(hit.hitFlash > 0.5, 'expected hit flash on damage');
  const healed = tracker.update('m1', 0.95, 0.05, 1100);
  assert.ok(healed.displayRatio >= 0.95, 'expected drain trail to jump up on heal');
});

test('settings sanitization, mode filtering, and mobile scaling behave properly', () => {
  assert.deepEqual(sanitizeNameplateSettings({ mode: 'hover', largeMobile: true }), {
    mode: 'hover',
    largeMobile: true,
  });
  assert.equal(sanitizeNameplateSettings({ mode: 'invalid' }).mode, 'always');
  assert.equal(shouldIncludeNameplate('off', { kind: 'monster', isTarget: true, isHovered: true, hpRatio: 0.1 }), false);
  assert.equal(shouldIncludeNameplate('hover', { kind: 'monster', isTarget: false, isHovered: false, hpRatio: 1 }), false);
  assert.equal(shouldIncludeNameplate('hover', { kind: 'monster', isTarget: false, isHovered: true, hpRatio: 1 }), true);
  assert.equal(shouldIncludeNameplate('hover', { kind: 'monster', isTarget: true, isHovered: false, hpRatio: 1 }), true);
  assert.equal(shouldIncludeNameplate('hover', { kind: 'monster', isTarget: false, isHovered: false, hpRatio: 0.5 }), true);
  assert.equal(shouldIncludeNameplate('always', { kind: 'npc', isTarget: false, isHovered: false, hpRatio: 1 }), true);
  const std = computeLabelScale(22, 22, false);
  const big = computeLabelScale(22, 22, true);
  assert.ok(big > std * 1.2, 'expected mobile larger option to scale cleanly');
});

test('crowd overlap solver & canvas renderer benchmark: 150 creatures on desktop & mobile', () => {
  const ctx = makeMockCtx();
  const floaters: OverlayFloaterDraw[] = Array.from({ length: 24 }, (_, idx) => ({
    text: idx % 3 === 0 ? '+185' : idx % 5 === 0 ? '412!' : '-92',
    color: idx % 3 === 0 ? '#34d399' : idx % 5 === 0 ? '#fde047' : '#f87171',
    variant: idx % 3 === 0 ? 'heal' : idx % 5 === 0 ? 'crit' : 'normal',
    screenX: 160 + (idx * 43) % 800,
    screenY: 140 + (idx * 29) % 500,
    age: (idx % 10) * 0.08,
    duration: 1.0,
    scale: 1,
  }));

  for (const cfg of [
    { label: 'desktop 1440x900', w: 1440, h: 900, dpr: 2, largeMobile: false },
    { label: 'mobile 390x844', w: 390, h: 844, dpr: 2, largeMobile: true },
  ]) {
    const items = makeCrowd(150, cfg.w, cfg.h);
    const frames = 120;
    const t0 = performance.now();
    for (let f = 0; f < frames; f++) {
      solveNameplateLayout(items, cfg.w, cfg.h, 22, cfg.largeMobile);
      drawNameplateOverlay(ctx, cfg.w, cfg.h, cfg.dpr, items, floaters, [], null, f * 0.016);
    }
    const elapsedMs = performance.now() - t0;
    const perFrameMs = elapsedMs / frames;
    const overlayMaxFps = Math.round(1000 / Math.max(0.05, perFrameMs));

    const selfItem = items.find((i) => i.kind === 'self')!;
    const bossItem = items.find((i) => i.kind === 'boss')!;
    const targetItem = items.find((i) => i.isTarget)!;
    assert.equal(selfItem.showName, true);
    assert.equal(bossItem.showName, true);
    assert.equal(targetItem.showName, true);
    assert.ok(perFrameMs < 8, `overlay frame too slow on ${cfg.label}: ${perFrameMs.toFixed(2)}ms`);

    console.log(
      `[bench] ${cfg.label} | 150 creatures + 24 floaters | ${perFrameMs.toFixed(3)} ms/frame CPU | ~${overlayMaxFps} theoretical overlay FPS`
    );
  }
});

test('resolveFloaterStacks lifts combat numbers above nameplates and stacks multiple hits vertically', () => {
  const plate: NameplateItem = {
    id: 'self',
    kind: 'self',
    name: 'BAZANVAN',
    level: 85,
    hpRatio: 0.85,
    displayHpRatio: 0.85,
    hitFlash: 0,
    isTarget: false,
    isHovered: false,
    screenX: 195,
    screenY: 360,
    camDist: 18,
    priority: 100,
    scale: 1,
    drawX: 195,
    drawY: 360,
    barW: 54,
    barH: 5,
    fontSize: 12,
    alpha: 1,
    showName: true,
    showLevel: false,
    showBar: true,
  };
  const floaters: OverlayFloaterDraw[] = [
    // Newer normal hit spawned directly on top of player's name
    {
      text: '34',
      color: '#f87171',
      variant: 'normal',
      screenX: 195,
      screenY: 344,
      age: 0.08,
      duration: 1.0,
      scale: 1,
    },
    // Older CRIT spawned at the exact same spot
    {
      text: '185',
      color: '#fde047',
      variant: 'crit',
      screenX: 195,
      screenY: 344,
      age: 0.24,
      duration: 1.0,
      scale: 1,
    },
  ];

  const resolved = resolveFloaterStacks(floaters, [plate]);
  const plateTopY = plate.drawY - plate.barH - (plate.fontSize + 9);
  assert.ok(resolved[0].y < plateTopY, `newest hit should clear nameplate top (${resolved[0].y} < ${plateTopY})`);
  assert.ok(resolved[1].y < resolved[0].y - 16, `older CRIT should stack vertically above newer hit (${resolved[1].y} vs ${resolved[0].y})`);
});

test('player overhead identity renders all 4 vocation badges, Lv. XX pill text, and exposes no private fields', () => {
  const renderedTexts: string[] = [];
  const ctx = makeMockCtx();
  ctx.fillText = (text: string) => {
    renderedTexts.push(String(text));
  };

  const vocations = ['knight', 'paladin', 'druid', 'sorcerer'] as const;
  for (const voc of vocations) {
    assert.doesNotThrow(() => drawVocationBadge(ctx, 60, 60, 12, voc));
  }

  const players: NameplateItem[] = vocations.map((voc, idx) => ({
    id: `p_${voc}`,
    kind: idx === 0 ? 'self' : 'player',
    name: `Hero_${voc}`,
    vocation: voc,
    guildTag: idx === 1 ? 'SUN' : undefined,
    level: 40 + idx * 15,
    hpRatio: 0.9,
    displayHpRatio: 0.9,
    hitFlash: 0,
    isTarget: false,
    isHovered: false,
    isPartyMember: idx === 1,
    skull: idx === 2 ? 'white' : 'none',
    screenX: 100 + idx * 70,
    screenY: 220 + idx * 30,
    camDist: 18,
    priority: 0,
    scale: 1,
    drawX: 0,
    drawY: 0,
    barW: 44,
    barH: 5,
    fontSize: 11,
    alpha: 1,
    showName: true,
    showLevel: false,
    showBar: true,
  }));

  solveNameplateLayout(players, 390, 844, 18, true);
  drawNameplateOverlay(ctx, 390, 844, 2, players, [], [], null, 0.5);

  for (const p of players) {
    assert.equal(p.showName, true, `${p.id} should keep name visible`);
    assert.equal(p.showLevel, true, `${p.id} should keep level visible`);
    const keys = Object.keys(p);
    assert.equal(keys.includes('email'), false);
    assert.equal(keys.includes('isAdmin'), false);
    assert.equal(keys.includes('admin'), false);
    assert.equal(keys.includes('role'), false);
    assert.ok(
      renderedTexts.some((t) => t.includes(p.name)) &&
        renderedTexts.some((t) => t.includes(`Lv. ${p.level}`)),
      `expected rendered pill text to include "${p.name}" and "Lv. ${p.level}", got: ${renderedTexts.join(' | ')}`
    );
  }
  assert.ok(renderedTexts.some((t) => t.includes('[SUN]')), 'expected guild tag [SUN] to render');
});

