// Drawing. Reads the game state and never changes it (except for emptying the event list).

import { LANES, firstInLane, type Game, type GameEvent, type Item, type Kind } from './game.ts';

const COLORS = {
  background: '#1a0021',
  lane: '#2d0f36',
  belt: '#4a2a55',
  text: '#ffffff',
  muted: '#b9a9c0',
  production: '#f3615a',
  feature: '#3ecf9a',
  bug: '#f3615a',
  race: '#ffb020',
  heisenbug: '#c79bff',
  legacy: '#9aa7b4',
};

interface Effect {
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
}

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly canvas: HTMLCanvasElement;
  private readonly productionLabel: string;
  private width = 0;
  private height = 0;
  private effects: Effect[] = [];
  /** 1 right after an incident, then fades to 0. */
  private alarm = 0;
  private time = 0;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(canvas: HTMLCanvasElement, productionLabel: string) {
    this.canvas = canvas;
    this.productionLabel = productionLabel;
    this.ctx = canvas.getContext('2d')!;
    this.resize();
  }

  /** Matches the drawing size to the size on the page, so it stays sharp on every screen. */
  resize(): void {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    this.canvas.width = Math.round(this.width * ratio);
    this.canvas.height = Math.round(this.height * ratio);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  private get laneHeight(): number {
    return this.height / LANES;
  }

  private get size(): number {
    return Math.min(this.laneHeight * 0.3, 26);
  }

  /** Width of the "production" strip on the right. */
  private get goal(): number {
    return Math.max(34, this.width * 0.06);
  }

  private place(item: Item): { x: number; y: number } {
    const start = -this.size;
    const end = this.width - this.goal;
    return { x: start + (end - start) * item.x, y: (item.lane + 0.5) * this.laneHeight };
  }

  /** The item under a click or a touch. The target is larger than the drawing, for thumbs. */
  itemAt(game: Game, x: number, y: number): Item | undefined {
    const reach = Math.max(this.size * 1.4, 30);
    let best: Item | undefined;
    let bestDistance = reach;
    for (const item of game.items) {
      const p = this.place(item);
      const distance = Math.hypot(p.x - x, p.y - y);
      if (distance < bestDistance) {
        best = item;
        bestDistance = distance;
      }
    }
    return best;
  }

  draw(game: Game, dt: number): void {
    this.time += dt;
    this.readEvents(game);
    const { ctx, width, height } = this;

    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, width, height);
    for (let lane = 0; lane < LANES; lane++) this.drawLane(game, lane);
    this.drawProduction();
    for (const item of game.items) this.drawItem(item);
    this.drawEffects(dt);

    if (this.alarm > 0) {
      ctx.globalAlpha = this.alarm * 0.35;
      ctx.fillStyle = COLORS.production;
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = 1;
      this.alarm = Math.max(0, this.alarm - dt * 2);
    }
  }

  private readEvents(game: Game): void {
    for (const event of game.events.splice(0)) this.showEvent(event);
  }

  private showEvent(event: GameEvent): void {
    if (event.type === 'incident') this.alarm = this.calm ? 0.4 : 1;
    if (!('item' in event)) return;
    const { x, y } = this.place(event.item);
    const texts = {
      fixed: `+${event.points}`,
      shipped: `+${event.points}`,
      dropped: String(event.points),
      damaged: '1/2',
      incident: '500',
    };
    const good = event.type === 'fixed' || event.type === 'shipped';
    this.effects.push({
      x: Math.min(Math.max(x, 20), this.width - this.goal - 24),
      y,
      text: texts[event.type],
      color: good ? COLORS.feature : COLORS.race,
      age: 0,
    });
  }

  private drawLane(game: Game, lane: number): void {
    const { ctx } = this;
    const y = lane * this.laneHeight;
    const middle = y + this.laneHeight / 2;
    const end = this.width - this.goal;

    ctx.fillStyle = COLORS.lane;
    ctx.fillRect(0, y + 3, end, this.laneHeight - 6);

    // The moving dashes show the direction of the pipeline.
    ctx.strokeStyle = COLORS.belt;
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 14]);
    ctx.lineDashOffset = this.calm ? 0 : -this.time * 40;
    ctx.beginPath();
    ctx.moveTo(0, middle);
    ctx.lineTo(end, middle);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = COLORS.muted;
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(String(lane + 1), 8, y + 9);

    // A ring around the item that the keyboard would hit.
    const target = firstInLane(game, lane);
    if (target) {
      const p = this.place(target);
      ctx.strokeStyle = COLORS.belt;
      ctx.beginPath();
      ctx.arc(p.x, p.y, this.size * 1.4, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  private drawProduction(): void {
    const { ctx, height, goal } = this;
    const x = this.width - goal;
    ctx.fillStyle = COLORS.production;
    ctx.fillRect(x, 0, goal, height);
    ctx.save();
    ctx.translate(x + goal / 2, height / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = COLORS.background;
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.productionLabel, 0, 0);
    ctx.restore();
  }

  private drawItem(item: Item): void {
    const { ctx } = this;
    const { x, y } = this.place(item);
    ctx.save();
    ctx.translate(x, y);
    if (item.kind === 'heisenbug') ctx.globalAlpha = 0.1 + 0.9 * Math.abs(Math.cos(item.age * 1.8));
    drawKind(ctx, item.kind, this.size, this.calm ? 0 : item.age, item.hitsLeft);
    ctx.restore();
  }

  private drawEffects(dt: number): void {
    const { ctx } = this;
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const effect of this.effects) {
      effect.age += dt;
      ctx.globalAlpha = Math.max(0, 1 - effect.age / 0.8);
      ctx.fillStyle = effect.color;
      ctx.fillText(effect.text, effect.x, effect.y - (this.calm ? 0 : effect.age * 40));
    }
    ctx.globalAlpha = 1;
    this.effects = this.effects.filter((e) => e.age < 0.8);
  }
}

/** Draws one item around the point (0, 0). Kinds differ in shape too, not only in colour. */
export function drawKind(ctx: CanvasRenderingContext2D, kind: Kind, size: number, age: number, hitsLeft = 1): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (kind === 'feature') {
    ctx.fillStyle = COLORS.feature;
    ctx.beginPath();
    ctx.roundRect(-size, -size * 0.85, size * 2, size * 1.7, size * 0.3);
    ctx.fill();
    ctx.strokeStyle = COLORS.background;
    ctx.lineWidth = size * 0.2;
    ctx.beginPath();
    ctx.moveTo(-size * 0.4, 0);
    ctx.lineTo(-size * 0.1, size * 0.32);
    ctx.lineTo(size * 0.45, -size * 0.35);
    ctx.stroke();
    return;
  }

  const color = COLORS[kind];
  const long = kind === 'race' ? 1.15 : 0.9;
  const wide = kind === 'race' ? 0.5 : kind === 'legacy' ? 0.85 : 0.68;

  // Six legs. The front and back pairs move opposite to the middle one.
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, size * 0.12);
  ctx.beginPath();
  for (const [i, at] of [-0.45, 0, 0.45].entries()) {
    const step = Math.sin(age * 14 + i * Math.PI) * size * 0.14;
    for (const side of [-1, 1]) {
      ctx.moveTo(at * size, side * size * wide * 0.7);
      ctx.lineTo(at * size + step * side, side * size * (wide + 0.35));
    }
  }
  // Antennae.
  for (const side of [-1, 1]) {
    ctx.moveTo(size * long * 0.8, side * size * 0.15);
    ctx.lineTo(size * (long + 0.35), side * size * 0.4);
  }
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, 0, size * long, size * wide, 0, 0, Math.PI * 2);
  ctx.fill();

  // The line between the wings, and the head.
  ctx.strokeStyle = COLORS.background;
  ctx.beginPath();
  ctx.moveTo(-size * long * 0.8, 0);
  ctx.lineTo(size * long * 0.45, 0);
  ctx.moveTo(size * long * 0.45, -size * wide * 0.8);
  ctx.lineTo(size * long * 0.45, size * wide * 0.8);
  ctx.stroke();

  if (kind === 'race') {
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (const y of [-0.35, 0, 0.35]) {
      ctx.moveTo(-size * 1.4, y * size);
      ctx.lineTo(-size * 1.9, y * size);
    }
    ctx.stroke();
  }

  if (kind === 'legacy' && hitsLeft > 1) {
    // The shell that takes the first hit.
    ctx.strokeStyle = COLORS.text;
    ctx.lineWidth = size * 0.16;
    ctx.beginPath();
    ctx.ellipse(0, 0, size * long, size * wide, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}
