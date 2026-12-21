// Connects the rules, the drawing and the player: page elements, input and the game loop.

import { KINDS, LANES, START_UPTIME, createGame, firstInLane, hitItem, multiplierFor, rollback, update, type Game, type Kind } from './game.ts';
import { strings, type Lang } from './i18n.ts';
import { Renderer, drawKind } from './render.ts';

const BEST_KEY = 'friday-deploy-best';

function readBest(): number {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0; // Storage can be blocked. The game works without it.
  }
}

function saveBest(score: number): void {
  try {
    localStorage.setItem(BEST_KEY, String(score));
  } catch {
    // Same as above.
  }
}

/** Creates an element with a class and text. Text is never parsed as HTML. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/** Puts the game inside `root`. Returns a function that removes it. */
export function mount(root: HTMLElement, lang: Lang = 'en'): () => void {
  const t = strings[lang];
  let game: Game = createGame();
  let phase: 'ready' | 'playing' | 'paused' | 'over' = 'ready';
  let best = readBest();
  let frame = 0;
  let last = 0;

  // --- Page elements ---
  const wrap = el('div', 'fd');
  const hud = el('div', 'fd-hud');
  const stat = (label: string): HTMLElement => {
    const box = el('div', 'fd-stat');
    const value = el('strong');
    box.append(el('span', '', label), value);
    hud.append(box);
    return value;
  };
  const scoreEl = stat(t.score);
  const releaseEl = stat(t.release);
  const uptimeEl = stat(t.uptime);
  const streakEl = stat(t.streak);
  const bestEl = stat(t.best);
  const rollbackBtn = el('button', 'fd-rollback');
  rollbackBtn.type = 'button';
  hud.append(rollbackBtn);

  const stage = el('div', 'fd-stage');
  const canvas = el('canvas', 'fd-canvas');
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', t.canvas);
  const overlay = el('div', 'fd-overlay');
  stage.append(canvas, overlay);
  wrap.append(hud, stage, el('p', 'fd-controls', t.controls));
  root.append(wrap);

  const renderer = new Renderer(canvas, t.production);

  // --- Screens over the field ---
  function showOverlay(title: string, text: string, button: string, action: () => void, extra?: HTMLElement): void {
    const start = el('button', 'fd-button', button);
    start.type = 'button';
    start.addEventListener('click', action);
    const message = el('div', 'fd-message');
    message.setAttribute('role', 'status');
    message.append(el('p', 'fd-title', title));
    if (text) message.append(el('p', '', text));
    overlay.replaceChildren(message, ...(extra ? [extra] : []), start);
    overlay.hidden = false;
  }

  function legend(): HTMLElement {
    const list = el('ul', 'fd-legend');
    for (const kind of Object.keys(KINDS) as Kind[]) {
      const row = el('li');
      const icon = el('canvas');
      icon.width = icon.height = 72;
      icon.setAttribute('aria-hidden', 'true');
      const ctx = icon.getContext('2d')!;
      ctx.translate(kind === 'race' ? 40 : 36, 36);
      drawKind(ctx, kind, 18, 0, KINDS[kind].hits);
      row.append(icon, el('span', '', t[kind]));
      list.append(row);
    }
    return list;
  }

  // --- Phases ---
  function start(): void {
    game = createGame();
    resume();
  }

  function resume(): void {
    phase = 'playing';
    overlay.hidden = true;
    canvas.focus({ preventScroll: true });
    last = performance.now();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(loop);
  }

  function pause(): void {
    if (phase !== 'playing') return;
    phase = 'paused';
    cancelAnimationFrame(frame);
    showOverlay(t.paused, '', t.resume, resume);
    showStats();
  }

  function finish(): void {
    phase = 'over';
    const record = game.score > best;
    if (record) {
      best = game.score;
      saveBest(best);
    }
    const text = t.overText.replace('{score}', String(game.score)).replace('{release}', String(game.release));
    showOverlay(t.over, record ? `${text} ${t.record}` : text, t.again, start);
    // A last fast tap should not start a new game before the player sees the result.
    const again = overlay.querySelector('button')!;
    again.disabled = true;
    setTimeout(() => {
      again.disabled = false;
    }, 600);
    showStats();
  }

  // --- Loop ---
  function loop(now: number): void {
    // After a slow frame the game slows down instead of jumping ahead.
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    update(game, dt);
    renderer.draw(game, dt);
    showStats();
    if (game.over) finish();
    else frame = requestAnimationFrame(loop);
  }

  function setText(node: HTMLElement, text: string): void {
    if (node.textContent !== text) node.textContent = text;
  }

  function showStats(): void {
    setText(scoreEl, String(game.score));
    setText(releaseEl, String(game.release));
    setText(uptimeEl, '●'.repeat(game.uptime) + '○'.repeat(START_UPTIME - game.uptime));
    uptimeEl.setAttribute('aria-label', `${game.uptime}/${START_UPTIME}`);
    setText(streakEl, `${game.streak} (×${multiplierFor(game.streak)})`);
    setText(bestEl, String(best));
    setText(rollbackBtn, `${t.rollback} (${game.rollbacks})`);
    rollbackBtn.disabled = phase !== 'playing' || game.rollbacks === 0;
  }

  // --- Input ---
  function onPointer(event: PointerEvent): void {
    if (phase !== 'playing') return;
    const box = canvas.getBoundingClientRect();
    const item = renderer.itemAt(game, event.clientX - box.left, event.clientY - box.top);
    if (item) hitItem(game, item.id);
  }

  function onKey(event: KeyboardEvent): void {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    const lane = Number(event.key) - 1;
    if (Number.isInteger(lane) && lane >= 0 && lane < LANES) {
      const item = firstInLane(game, lane);
      if (item) hitItem(game, item.id);
    } else if (event.key === ' ') {
      rollback(game);
    } else if (event.key.toLowerCase() === 'p') {
      pause();
    } else {
      return;
    }
    event.preventDefault();
  }

  function onRollback(): void {
    rollback(game);
    canvas.focus({ preventScroll: true });
  }

  const onHidden = (): void => {
    if (document.hidden) pause();
  };

  canvas.addEventListener('pointerdown', onPointer);
  canvas.addEventListener('keydown', onKey);
  rollbackBtn.addEventListener('click', onRollback);
  document.addEventListener('visibilitychange', onHidden);
  const observer = new ResizeObserver(() => {
    renderer.resize();
    renderer.draw(game, 0);
  });
  observer.observe(canvas);

  showStats();
  showOverlay(t.title, t.intro, t.start, start, legend());

  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    document.removeEventListener('visibilitychange', onHidden);
    wrap.remove();
  };
}
