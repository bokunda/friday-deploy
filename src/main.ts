
// Connects the rules, the drawing and the player: page elements, input and the game loop.

import {
  KINDS,
  LANES,
  START_UPTIME,
  createGame,
  firstInLane,
  hitItem,
  multiplierFor,
  rollback,
  update,
  type Difficulty,
  type Game,
  type Kind,
} from './game.ts';
import { strings, type Lang } from './i18n.ts';
import { Renderer, drawKind } from './render.ts';

const BEST_KEY = 'friday-deploy-best';

function bestKey(difficulty: Difficulty): string {
  return difficulty === 'normal' ? BEST_KEY : `${BEST_KEY}-${difficulty}`;
}

function readBest(difficulty: Difficulty): number {
  try {
    return Number(localStorage.getItem(bestKey(difficulty))) || 0;
  } catch {
    return 0;
  }
}

function saveBest(difficulty: Difficulty, score: number): void {
  try {
    localStorage.setItem(bestKey(difficulty), String(score));
  } catch {
    // Storage can be blocked. The game works without it.
  }
}

/** Creates an element with a class and text. Text is never parsed as HTML. */
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/** Puts the game inside root. Returns a function that removes it. */
export function mount(root: HTMLElement, lang: Lang = 'en'): () => void {
  const t = strings[lang];

  let selectedDifficulty: Difficulty = 'normal';
  let game: Game = createGame(selectedDifficulty);
  let phase: 'ready' | 'playing' | 'paused' | 'over' = 'ready';
  let best = readBest(selectedDifficulty);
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

  // --- Difficulty selection ---
  function difficultySelector(): HTMLElement {
    const section = el('div', 'fd-difficulty');
    const label = el('p', 'fd-difficulty-label', t.difficulty);
    label.id = 'fd-difficulty-label';
    section.append(label);

    const choices = el('div', 'fd-difficulty-choices');
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-labelledby', label.id);

    const difficulties: { value: Difficulty; label: string }[] = [
      { value: 'easy', label: t.easy },
      { value: 'normal', label: t.normal },
      { value: 'hard', label: t.hard },
    ];

    for (const difficulty of difficulties) {
      const button = el('button', 'fd-difficulty-button', difficulty.label);
      button.type = 'button';
      button.setAttribute(
        'aria-pressed',
        String(selectedDifficulty === difficulty.value),
      );

      button.addEventListener('click', () => {
        selectedDifficulty = difficulty.value;
        best = readBest(selectedDifficulty);

        for (const choice of choices.querySelectorAll('button')) {
          choice.setAttribute(
            'aria-pressed',
            String(choice === button),
          );
        }

        showStats();
      });

      choices.append(button);
    }

    section.append(choices);
    return section;
  }

  function startOptions(includeLegend = false): HTMLElement {
    const options = el('div', 'fd-start-options');
    options.append(difficultySelector());

    if (includeLegend) {
      options.append(legend());
    }

    return options;
  }

  // --- Screens over the field ---
  function showOverlay(
    title: string,
    text: string,
    button: string,
    action: () => void,
    extra?: HTMLElement,
  ): void {
    const start = el('button', 'fd-button', button);
    start.type = 'button';
    start.addEventListener('click', action);

    const message = el('div', 'fd-message');
    message.setAttribute('role', 'status');
    message.append(el('p', 'fd-title', title));

    if (text) {
      message.append(el('p', '', text));
    }

    overlay.replaceChildren(
      message,
      ...(extra ? [extra] : []),
      start,
    );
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
    best = readBest(selectedDifficulty);
    game = createGame(selectedDifficulty);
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
      saveBest(game.difficulty, best);
    }

    const resultText = t.overText
      .replace('{score}', String(game.score))
      .replace('{release}', String(game.release));

    showOverlay(
      t.over,
      record ? `${resultText} ${t.record}` : resultText,
      t.again,
      start,
      startOptions(),
    );

    // Select the main restart button, not a difficulty button.
    const again = overlay.querySelector<HTMLButtonElement>('.fd-button')!;

    again.disabled = true;
    setTimeout(() => {
      again.disabled = false;
    }, 600);

    showStats();
  }

  // --- Loop ---
  function loop(now: number): void {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;

    update(game, dt);
    renderer.draw(game, dt);
    showStats();

    if (game.over) {
      finish();
    } else {
      frame = requestAnimationFrame(loop);
    }
  }

  function setText(node: HTMLElement, text: string): void {
    if (node.textContent !== text) {
      node.textContent = text;
    }
  }

  function showStats(): void {
    setText(scoreEl, String(game.score));
    setText(releaseEl, String(game.release));
    setText(
      uptimeEl,
      '●'.repeat(game.uptime) + '○'.repeat(START_UPTIME - game.uptime),
    );

    uptimeEl.setAttribute('aria-label', `${game.uptime}/${START_UPTIME}`);
    setText(streakEl, `${game.streak} (×${multiplierFor(game.streak)})`);
    setText(bestEl, String(best));
    setText(rollbackBtn, `${t.rollback} (${game.rollbacks})`);

    rollbackBtn.disabled =
      phase !== 'playing' || game.rollbacks === 0;
  }

  // --- Input ---
  function onPointer(event: PointerEvent): void {
    if (phase !== 'playing') return;

    const box = canvas.getBoundingClientRect();
    const item = renderer.itemAt(
      game,
      event.clientX - box.left,
      event.clientY - box.top,
    );

    if (item) {
      hitItem(game, item.id);
    }
  }

  function onKey(event: KeyboardEvent): void {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) {
      return;
    }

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
  showOverlay(
    t.title,
    t.intro,
    t.start,
    start,
    startOptions(true),
  );

  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    document.removeEventListener('visibilitychange', onHidden);
    wrap.remove();
  };
}
