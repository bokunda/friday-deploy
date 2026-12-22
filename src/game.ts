
 // Game rules. No canvas and no DOM in this file, so every rule can be tested with plain Node.

export const LANES = 4;
export const START_UPTIME = 3;
export const MAX_ROLLBACKS = 2;
/** Items handled (shipped or fixed) before the next release starts. */
export const ITEMS_PER_RELEASE = 12;

export type Difficulty = 'easy' | 'normal' | 'hard';

export type Kind = 'feature' | 'bug' | 'race' | 'heisenbug' | 'legacy';

export interface KindRules {
  /** Speed compared to a normal item. */
  speed: number;
  /** Hits needed to remove it. */
  hits: number;
  /** Points for fixing it (or, for a feature, for shipping it). */
  points: number;
  /** First release in which it can appear. */
  fromRelease: number;
  /** How often it is picked, compared to the others. */
  weight: number;
}

// Want to add a new kind of bug? Start here, then draw it in render.ts and describe it in i18n.ts.
export const KINDS: Record<Kind, KindRules> = {
  feature: { speed: 1, hits: 1, points: 5, fromRelease: 1, weight: 5 },
  bug: { speed: 1, hits: 1, points: 10, fromRelease: 1, weight: 6 },
  race: { speed: 1.7, hits: 1, points: 20, fromRelease: 2, weight: 2 },
  heisenbug: { speed: 1, hits: 1, points: 25, fromRelease: 3, weight: 2 },
  legacy: { speed: 0.7, hits: 2, points: 30, fromRelease: 4, weight: 2 },
};

export interface Item {
  id: number;
  kind: Kind;
  lane: number;
  /** Position in the pipeline: 0 is the commit, 1 is production. */
  x: number;
  hitsLeft: number;
  /** Seconds since it appeared. */
  age: number;
}

export type GameEvent =
  | { type: 'fixed' | 'damaged' | 'dropped' | 'shipped' | 'incident'; item: Item; points: number }
  | { type: 'release' | 'rollback' | 'over' };

export interface Game {
  difficulty: Difficulty;
  over: boolean;
  items: Item[];
  score: number;
  uptime: number;
  release: number;
  streak: number;
  rollbacks: number;
  handled: number;
  spawnIn: number;
  nextId: number;
  /** What happened since the events were last read. The renderer empties this list. */
  events: GameEvent[];
}

export function createGame(difficulty: Difficulty = 'normal'): Game {
  return {
    difficulty,
    over: false,
    items: [],
    score: 0,
    uptime: START_UPTIME,
    release: 1,
    streak: 0,
    rollbacks: 1,
    handled: 0,
    spawnIn: 0.5,
    nextId: 1,
    events: [],
  };
}

export const isBug = (kind: Kind): boolean => kind !== 'feature';

/** Part of the pipeline that a normal item crosses in one second. */
export const speedFor = (release: number, difficulty: Difficulty = 'normal'): number => {
  const normalSpeed = Math.min(0.13 * 1.1 ** (release - 1), 0.6);
  const factor = difficulty === 'easy' ? 0.8 : difficulty === 'hard' ? 1.2 : 1;
  return normalSpeed * factor;
};

/** Seconds between two new items. */
export const spawnDelayFor = (release: number, difficulty: Difficulty = 'normal'): number => {
  const normalDelay = Math.max(1.3 * 0.9 ** (release - 1), 0.28);
  const factor = difficulty === 'easy' ? 1.25 : difficulty === 'hard' ? 0.8 : 1;
  return normalDelay * factor;
};

/** Points are multiplied by 2 after 5 fixes in a row, by 3 after 10, and so on up to 5. */
export const multiplierFor = (streak: number): number => Math.min(1 + Math.floor(streak / 5), 5);

/** Picks a kind that is allowed in this release. `roll` is a number from 0 up to 1. */
export function pickKind(release: number, roll: number): Kind {
  const allowed = (Object.keys(KINDS) as Kind[]).filter((k) => KINDS[k].fromRelease <= release);
  const total = allowed.reduce((sum, k) => sum + KINDS[k].weight, 0);
  let left = roll * total;
  for (const kind of allowed) {
    left -= KINDS[kind].weight;
    if (left < 0) return kind;
  }
  return 'bug';
}

function spawn(game: Game, random: () => number): void {
  // Leave room between items: use only lanes whose start is free.
  const free: number[] = [];
  for (let lane = 0; lane < LANES; lane++) {
    if (!game.items.some((i) => i.lane === lane && i.x < 0.16)) free.push(lane);
  }
  if (free.length === 0) return;
  const kind = pickKind(game.release, random());
  const lane = free[Math.floor(random() * free.length)];
  game.items.push({ id: game.nextId++, kind, lane, x: 0, hitsLeft: KINDS[kind].hits, age: 0 });
}

function countHandled(game: Game, amount = 1): void {
  game.handled += amount;
  const release = 1 + Math.floor(game.handled / ITEMS_PER_RELEASE);
  if (release > game.release) {
    game.release = release;
    game.events.push({ type: 'release' });
  }
}

/** Moves the game forward by `dt` seconds. `random` can be replaced in tests. */
export function update(game: Game, dt: number, random: () => number = Math.random): void {
  if (game.over) return;

  const speed = speedFor(game.release, game.difficulty);
  for (const item of game.items) {
    item.x += speed * KINDS[item.kind].speed * dt;
    item.age += dt;
  }

  const arrived = game.items.filter((i) => i.x >= 1);
  game.items = game.items.filter((i) => i.x < 1);
  for (const item of arrived) {
    if (isBug(item.kind)) {
      game.uptime--;
      game.streak = 0;
      game.events.push({ type: 'incident', item, points: 0 });
      if (game.uptime <= 0) {
        game.over = true;
        game.events.push({ type: 'over' });
        return;
      }
    } else {
      const { points } = KINDS[item.kind];
      game.score += points;
      game.events.push({ type: 'shipped', item, points });
      countHandled(game);
    }
  }

  game.spawnIn -= dt;
  if (game.spawnIn <= 0) {
    spawn(game, random);
    game.spawnIn = spawnDelayFor(game.release, game.difficulty);
  }
}

/** The player hits one item. Bugs get fixed, features get dropped by mistake. */
export function hitItem(game: Game, id: number): void {
  const item = game.items.find((i) => i.id === id);
  if (!item || game.over) return;

  item.hitsLeft--;
  if (item.hitsLeft > 0) {
    game.events.push({ type: 'damaged', item, points: 0 });
    return;
  }
  game.items = game.items.filter((i) => i !== item);

  if (!isBug(item.kind)) {
    const lost = Math.min(game.score, 10);
    game.score -= lost;
    game.streak = 0;
    game.events.push({ type: 'dropped', item, points: -lost });
    return;
  }

  const points = KINDS[item.kind].points * multiplierFor(game.streak);
  game.score += points;
  game.streak++;
  if (game.streak % 10 === 0) game.rollbacks = Math.min(game.rollbacks + 1, MAX_ROLLBACKS);
  game.events.push({ type: 'fixed', item, points });
  countHandled(game);
}

/** The item closest to production in a lane. The keyboard always hits this one. */
export function firstInLane(game: Game, lane: number): Item | undefined {
  return game.items.filter((i) => i.lane === lane).sort((a, b) => b.x - a.x)[0];
}

/** Removes every bug on the screen. No points, but no incidents either. */
export function rollback(game: Game): boolean {
  if (game.over || game.rollbacks === 0) return false;
  game.rollbacks--;
  game.items = game.items.filter((i) => !isBug(i.kind));
  game.events.push({ type: 'rollback' });
  return true;
}
