export interface PreloadTask {
  kind: 'monster' | 'world_shaders';
  id: string;
}

const ELDORIA_PRIORITY_MONSTERS = [
  'rat',
  'cave_rat',
  'forest_wolf',
  'wolf',
  'giant_spider',
  'spider',
  'goblin',
  'mireworm',
  'skeleton_warrior',
  'skeleton',
  'orc_warrior',
  'orc',
  'cave_troll',
  'bandit_rogue',
  'frost_wolf',
  'bog_leech',
] as const;

const DESERT_EGYPT_PRIORITY_MONSTERS = [
  'desert_scarab',
  'sand_scorpion',
  'jackal_stalker',
  'dune_stalker',
  'mummy',
  'sun_golem',
  'anubis_guard',
  'sand_wyrmling',
  'scarab_swarmer',
  'nomad_raider',
] as const;

const CAVE_BOSS_PRIORITY_MONSTERS = [
  'dragon_hatchling',
  'cyclops_titan',
  'cyclops',
  'shadow_demon',
  'demon',
  'necropolis_lich',
  'pharaoh_tutankhamen',
  'broodmother_queen',
  'frost_giant_ymir',
  'elder_wyrm',
] as const;

/**
 * Produces a deterministic, duplicate-free preload order starting with
 * Eldoria outskirts -> Desert & Egypt -> Caves & Bosses -> all remaining templates.
 */
export function buildPrioritizedMonsterPreloadList(allTemplateIds: readonly string[]): string[] {
  const available = new Set(allTemplateIds);
  const ordered: string[] = [];
  const seen = new Set<string>();

  const pushIfAvailable = (id: string) => {
    if (available.has(id) && !seen.has(id)) {
      seen.add(id);
      ordered.push(id);
    }
  };

  for (const id of ELDORIA_PRIORITY_MONSTERS) pushIfAvailable(id);
  for (const id of DESERT_EGYPT_PRIORITY_MONSTERS) pushIfAvailable(id);
  for (const id of CAVE_BOSS_PRIORITY_MONSTERS) pushIfAvailable(id);

  const remaining = allTemplateIds.filter((id) => !seen.has(id)).sort();
  for (const id of remaining) {
    seen.add(id);
    ordered.push(id);
  }
  return ordered;
}

export interface PreloadStepContext {
  nowMs: number;
  lastFrameMs: number;
  hasInFlightAsync: boolean;
}

export interface PreloadSchedulerConfig {
  startupGraceMs?: number;
  maxFrameTimeForWorkMs?: number;
  perFrameBudgetMs?: number;
  minIntervalBetweenShaderTasksMs?: number;
}

/**
 * Stateful time-sliced background preload queue.
 * Never exceeds perFrameBudgetMs and pauses automatically when the main thread
 * just experienced a frame spike so movement & combat stay hitch-free.
 */
export class BackgroundPreloadScheduler {
  private tasks: PreloadTask[] = [];
  private cursor = 0;
  private startMs = 0;
  private lastShaderTaskMs = -Infinity;
  private readonly startupGraceMs: number;
  private readonly maxFrameTimeForWorkMs: number;
  private readonly perFrameBudgetMs: number;
  private readonly minIntervalBetweenShaderTasksMs: number;

  constructor(templateIds: readonly string[], config: PreloadSchedulerConfig = {}) {
    this.startupGraceMs = config.startupGraceMs ?? 250;
    this.maxFrameTimeForWorkMs = config.maxFrameTimeForWorkMs ?? 26;
    this.perFrameBudgetMs = config.perFrameBudgetMs ?? 3.0;
    this.minIntervalBetweenShaderTasksMs = config.minIntervalBetweenShaderTasksMs ?? 24;
    this.reset(templateIds, 0);
  }

  public reset(templateIds: readonly string[], nowMs = 0): void {
    const orderedMonsters = buildPrioritizedMonsterPreloadList(templateIds);
    this.tasks = [{ kind: 'world_shaders', id: 'cave_materials' }];
    for (const id of orderedMonsters) {
      this.tasks.push({ kind: 'monster', id });
    }
    this.cursor = 0;
    this.startMs = nowMs;
    this.lastShaderTaskMs = -Infinity;
  }

  public isDone(): boolean {
    return this.cursor >= this.tasks.length;
  }

  public getProgress(): { completed: number; total: number } {
    return { completed: this.cursor, total: this.tasks.length };
  }

  public peekNext(): PreloadTask | null {
    return this.cursor < this.tasks.length ? this.tasks[this.cursor] : null;
  }

  /**
   * Executes background preload tasks within a strict CPU time budget.
   * Stops cleanly if a previous frame spiked, startup grace has not elapsed,
   * or an async GPU shader compile is already in flight.
   */
  public step(
    ctx: PreloadStepContext,
    runTask: (task: PreloadTask) => { asyncStarted?: boolean } | void,
    getClockMs: () => number
  ): number {
    if (this.cursor >= this.tasks.length) return 0;
    if (ctx.hasInFlightAsync) return 0;
    if (this.startMs === 0 && ctx.nowMs > 0) {
      this.startMs = ctx.nowMs;
    }
    if (ctx.nowMs - this.startMs < this.startupGraceMs) return 0;
    if (ctx.lastFrameMs > this.maxFrameTimeForWorkMs) return 0;

    const startClock = getClockMs();
    let executed = 0;

    while (this.cursor < this.tasks.length) {
      const task = this.tasks[this.cursor];
      if (executed > 0) {
        const elapsed = getClockMs() - startClock;
        if (elapsed >= this.perFrameBudgetMs) break;
      }
      if (ctx.nowMs - this.lastShaderTaskMs < this.minIntervalBetweenShaderTasksMs && executed > 0) {
        break;
      }

      this.cursor++;
      executed++;
      const res = runTask(task);
      this.lastShaderTaskMs = ctx.nowMs;
      if (res && res.asyncStarted) {
        break;
      }
    }

    return executed;
  }
}
