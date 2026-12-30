import { COLS, ROWS, TILE } from '../rules/data.js';

export const WIDTH = COLS * TILE;
export const HEIGHT = ROWS * TILE;

// Các hàng neo theo mép đảo và tâm bốn đoạn đường ngang trong island.webp.
// Tọa độ mô phỏng luôn giữ nguyên. Cùng một phép chiếu dùng cho ô, nhân vật và hiệu ứng.
const ground = [0, 72, 120, 312, 360, HEIGHT];
const screen = [79, 107, 138, 299, 339, 403];

function interpolate(value, from, to) {
  let i = 1;
  while (i < from.length - 1 && value > from[i]) i++;
  const t = (value - from[i - 1]) / (from[i] - from[i - 1]);
  return to[i - 1] + (to[i] - to[i - 1]) * t;
}

function scaleAt(y) {
  return 0.705 + y * 0.0007;
}

// Mép phải phía xa của đảo thu vào nhanh hơn phần đường ở giữa.
const rightBank = 15 * TILE;
function bankScale(y) {
  return scaleAt(y) - Math.max(0, 340 - y) * 0.0007;
}

export function project(x, y, elevation = 0) {
  const floor = interpolate(y, ground, screen);
  const scale = scaleAt(floor);
  const center = WIDTH / 2 + (Math.min(x, rightBank) - WIDTH / 2) * scale;
  const screenX = center + Math.max(0, x - rightBank) * bankScale(floor);
  return { x: screenX, y: floor - elevation * scale, scale };
}

export function pickCell(screenX, screenY) {
  const scale = scaleAt(screenY);
  const bank = WIDTH / 2 + (rightBank - WIDTH / 2) * scale;
  const x =
    screenX > bank ? rightBank + (screenX - bank) / bankScale(screenY) : WIDTH / 2 + (screenX - WIDTH / 2) / scale;
  const y = interpolate(screenY, screen, ground);
  if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT) return null;
  return { c: Math.floor(x / TILE), r: Math.floor(y / TILE) };
}

export function cellOutline(c, r, inset = 2) {
  const x = c * TILE,
    y = r * TILE;
  const end = TILE - inset;
  return [
    project(x + inset, y + inset),
    project(x + end, y + inset),
    project(x + end, y + end),
    project(x + inset, y + end),
  ];
}

// Chặn biên vùng tác động trên mặt đảo trước khi chiếu, không tô lên trời hay vách đá.
export function rangeOutline(x, y, radius) {
  const points = [];
  for (let i = 0; i < 80; i++) {
    const a = (i * Math.PI) / 40;
    const u = Math.min(WIDTH, Math.max(0, x + Math.cos(a) * radius));
    const v = Math.min(HEIGHT, Math.max(0, y + Math.sin(a) * radius));
    points.push(project(u, v));
  }
  return points;
}
