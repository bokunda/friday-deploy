
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ITEMS_PER_RELEASE, KINDS, LANES, MAX_ROLLBACKS, START_UPTIME,
  createGame, firstInLane, hitItem, multiplierFor, pickKind, rollback, spawnDelayFor, speedFor, update,
} from '../src/game.ts';
import type { Difficulty, Game, Kind } from '../src/game.ts';
import { strings } from '../src/i18n.ts';

/** Puts an item straight into the pipeline and returns its id. */
function put(game: Game, kind: Kind, x = 0.5, lane = 0): number {
  const id = game.nextId++;
  game.items.push({ id, kind, lane, x, hitsLeft: KINDS[kind].hits, age: 0 });
  return id;
}

test('fixing a bug gives points and builds a streak', () => {
  const game = createGame();
  hitItem(game, put(game, 'bug'));
  assert.equal(game.score, 10);
  assert.equal(game.streak, 1);
  assert.equal(game.items.length, 0);
});

test('hitting a feature costs points and the streak, but never below zero', () => {
  const game = createGame();
  hitItem(game, put(game, 'bug'));
  hitItem(game, put(game, 'feature'));
  assert.equal(game.score, 0);
  assert.equal(game.streak, 0);
  hitItem(game, put(game, 'feature'));
  assert.equal(game.score, 0);
});

test('a legacy bug needs two hits', () => {
  const game = createGame();
  const id = put(game, 'legacy');
  hitItem(game, id);
  assert.equal(game.items.length, 1);
  hitItem(game, id);
  assert.equal(game.items.length, 0);
  assert.equal(game.score, 30);
});

test('a feature in production gives points, a bug causes an incident', () => {
  const game = createGame();
  put(game, 'feature', 0.999);
  put(game, 'bug', 0.999, 1);
  update(game, 0.05);
  assert.equal(game.score, 5);
  assert.equal(game.uptime, START_UPTIME - 1);
});

test('the game ends when uptime runs out, and then nothing changes', () => {
  const game = createGame();
  for (let i = 0; i < START_UPTIME; i++) {
    put(game, 'bug', 0.999);
    update(game, 0.05);
  }
  assert.equal(game.over, true);
  const id = put(game, 'bug');
  hitItem(game, id);
  update(game, 1);
  assert.equal(game.score, 0);
  assert.equal(rollback(game), false);
});

test('a new release starts after enough handled items and makes the game faster', () => {
  const game = createGame();
  for (let i = 0; i < ITEMS_PER_RELEASE; i++) hitItem(game, put(game, 'bug'));
  assert.equal(game.release, 2);
  assert.ok(speedFor(2) > speedFor(1));
  assert.ok(spawnDelayFor(2) < spawnDelayFor(1));
});

test('rollback removes bugs, keeps features and is limited', () => {
  const game = createGame();
  put(game, 'bug');
  put(game, 'legacy', 0.3, 1);
  put(game, 'feature', 0.3, 2);
  assert.equal(rollback(game), true);
  assert.deepEqual(game.items.map((i) => i.kind), ['feature']);
  assert.equal(rollback(game), false);
});

test('ten fixes in a row earn a rollback, up to the maximum', () => {
  const game = createGame();
  for (let i = 0; i < 40; i++) hitItem(game, put(game, 'bug'));
  assert.equal(game.rollbacks, MAX_ROLLBACKS);
});

test('the score multiplier grows with the streak up to 5', () => {
  assert.deepEqual([0, 4, 5, 10, 100].map(multiplierFor), [1, 1, 2, 3, 5]);
});

test('kinds only appear from their own release', () => {
  for (let roll = 0; roll < 1; roll += 0.01) {
    assert.ok(['feature', 'bug'].includes(pickKind(1, roll)));
  }
  assert.equal(pickKind(4, 0.999), 'legacy');
});

test('the keyboard targets the item closest to production', () => {
  const game = createGame();
  put(game, 'bug', 0.2, 3);
  const front = put(game, 'feature', 0.7, 3);
  assert.equal(firstInLane(game, 3)?.id, front);
  assert.equal(firstInLane(game, 0), undefined);
});

test('a long unattended game spawns only valid items and ends', () => {
  const game = createGame();
  let seconds = 0;
  while (!game.over && seconds < 600) {
    update(game, 0.05);
    for (const item of game.items) assert.ok(item.lane >= 0 && item.lane < LANES && item.x < 1);
    seconds += 0.05;
  }
  assert.equal(game.over, true);
});

test('every language has the same texts', () => {
  const keys = Object.keys(strings.en).sort();
  for (const [lang, texts] of Object.entries(strings)) {
    assert.deepEqual(Object.keys(texts).sort(), keys, lang);
  }
});

// --- Difficulty tests ---

test('a new game defaults to normal difficulty', () => {
  const game = createGame();
  assert.equal(game.difficulty, 'normal');
});

test('a game stores the selected difficulty', () => {
  const difficulties: Difficulty[] = ['easy', 'normal', 'hard'];

  for (const difficulty of difficulties) {
    assert.equal(createGame(difficulty).difficulty, difficulty);
  }
});

test('easy mode has slower items than normal mode', () => {
  for (const release of [1, 2, 5, 10]) {
    assert.ok(speedFor(release, 'easy') < speedFor(release, 'normal'));
  }
});

test('hard mode has faster items than normal mode', () => {
  for (const release of [1, 2, 5, 10]) {
    assert.ok(speedFor(release, 'hard') > speedFor(release, 'normal'));
  }
});

test('easy mode has longer spawn intervals than normal mode', () => {
  for (const release of [1, 2, 5, 10]) {
    assert.ok(spawnDelayFor(release, 'easy') > spawnDelayFor(release, 'normal'));
  }
});

test('hard mode has shorter spawn intervals than normal mode', () => {
  for (const release of [1, 2, 5, 10]) {
    assert.ok(spawnDelayFor(release, 'hard') < spawnDelayFor(release, 'normal'));
  }
});

test('normal difficulty preserves the original speed and spawn calculations', () => {
  for (const release of [1, 2, 5, 10, 20]) {
    const originalSpeed = Math.min(0.13 * 1.1 ** (release - 1), 0.6);
    const originalDelay = Math.max(1.3 * 0.9 ** (release - 1), 0.28);

    assert.equal(speedFor(release, 'normal'), originalSpeed);
    assert.equal(spawnDelayFor(release, 'normal'), originalDelay);
    assert.equal(speedFor(release), originalSpeed);
    assert.equal(spawnDelayFor(release), originalDelay);
  }
});
