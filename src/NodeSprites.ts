export const NODE_SIZE = 20;

export const NODE_RADIUS = NODE_SIZE / 2;

const SPRITE_PAD = 3;
const SPRITE_SIZE = NODE_SIZE + SPRITE_PAD * 2;
const SPRITE_SUPERSAMPLE = 4;

const SHADOW_RX = NODE_RADIUS * 1.3;
const SHADOW_RY = NODE_RADIUS * 1.05;
const SHADOW_PAD = 3;
const SHADOW_W = (SHADOW_RX + SHADOW_PAD) * 2;
const SHADOW_H = (SHADOW_RY + SHADOW_PAD) * 2;
const SHADOW_OFFSET_Y = NODE_RADIUS * 0.22;

export interface NodeSprite {
  canvas: HTMLCanvasElement;
  drawWidth: number;
  drawHeight: number;
  anchorX: number;
  anchorY: number;
}

export function makeBallSprite(color: string): NodeSprite {
  const canvas = document.createElement("canvas");
  canvas.width = SPRITE_SIZE * SPRITE_SUPERSAMPLE;
  canvas.height = SPRITE_SIZE * SPRITE_SUPERSAMPLE;
  const ctx = canvas.getContext("2d");
  if (ctx === null) throw new Error("2D sprite context unavailable");
  ctx.scale(SPRITE_SUPERSAMPLE, SPRITE_SUPERSAMPLE);

  const base = hexToRgb(color);
  const sheen = shade(base, 0.55);
  const r = NODE_RADIUS;
  const cx = SPRITE_SIZE / 2;
  const cy = SPRITE_SIZE / 2;
  const hx = cx;
  const hy = cy;
  const body = ctx.createRadialGradient(hx, hy, r * 0.1, hx, hy, r * 1.5);
  body.addColorStop(0, rgba(shade(base, 0.4), 1));
  body.addColorStop(0.45, rgba(base, 1));
  body.addColorStop(1, rgba(shade(base, -0.56), 1));
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  const rx = cx;
  const ry = cy;
  const rim = ctx.createRadialGradient(rx, ry, r * 0.45, rx, ry, r * 1.18);
  rim.addColorStop(0, rgba(sheen, 0));
  rim.addColorStop(0.62, rgba(sheen, 0));
  rim.addColorStop(0.88, rgba(sheen, 0.5));
  rim.addColorStop(1, rgba(sheen, 0.16));
  ctx.fillStyle = rim;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.restore();

  return {
    canvas,
    drawWidth: SPRITE_SIZE,
    drawHeight: SPRITE_SIZE,
    anchorX: SPRITE_SIZE / 2,
    anchorY: SPRITE_SIZE / 2,
  };
}

export function makeShadowSprite(): NodeSprite {
  const canvas = document.createElement("canvas");
  canvas.width = SHADOW_W * SPRITE_SUPERSAMPLE;
  canvas.height = SHADOW_H * SPRITE_SUPERSAMPLE;
  const ctx = canvas.getContext("2d");
  if (ctx === null) throw new Error("2D shadow context unavailable");
  ctx.scale(SPRITE_SUPERSAMPLE, SPRITE_SUPERSAMPLE);

  const cx = SHADOW_W / 2;
  const cy = SHADOW_H / 2;
  // A broad, faint penumbra plus a darker, concentrated contact core; layering
  // the two gives the soft-to-sharp falloff of a real shadow rather than a
  // uniform glow.
  fillEllipseGradient(ctx, cx, cy, SHADOW_RX, SHADOW_RY, [
    [0, "rgba(0, 0, 0, 0.20)"],
    [0.55, "rgba(0, 0, 0, 0.13)"],
    [0.8, "rgba(0, 0, 0, 0.05)"],
    [1, "rgba(0, 0, 0, 0)"],
  ]);
  fillEllipseGradient(ctx, cx, cy, SHADOW_RX * 0.7, SHADOW_RY * 0.7, [
    [0, "rgba(0, 0, 0, 0.32)"],
    [0.7, "rgba(0, 0, 0, 0.15)"],
    [1, "rgba(0, 0, 0, 0)"],
  ]);

  // Light is overhead, so the shadow has no sideways offset; a small downward
  // drop and gentle vertical squash ground the node under a near-top-down view.
  return {
    canvas,
    drawWidth: SHADOW_W,
    drawHeight: SHADOW_H,
    anchorX: SHADOW_W / 2,
    anchorY: SHADOW_H / 2 - SHADOW_OFFSET_Y,
  };
}

type Rgb = [number, number, number];

function hexToRgb(hex: string): Rgb {
  const h = hex.replace("#", "");
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function shade([r, g, b]: Rgb, amount: number): Rgb {
  if (amount >= 0) {
    return [r + (255 - r) * amount, g + (255 - g) * amount, b + (255 - b) * amount];
  }
  const k = 1 + amount;
  return [r * k, g * k, b * k];
}

function rgba([r, g, b]: Rgb, a: number): string {
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a})`;
}

function fillEllipseGradient(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  stops: Array<[number, string]>,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
