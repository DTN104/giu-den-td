import { TOWERS } from '../rules/data.js';
import { HEIGHT, project } from './projection.js';

const DEPTH = HEIGHT + 12;
const colors = Object.fromEntries(
  Object.entries(TOWERS).map(([id, def]) => [id, parseInt(def.color.slice(1), 16)]),
);
Object.assign(colors, { lantern: 0xffd56a, drum: 0xffa24a, bow: 0x7ff0e0 });
const arcs = { drum: 54, cannon: 40, lantern: 24, lotus: 27, fire: 36, fox: 23, dragon: 17 };

function burst(scene, kind, p, power) {
  const g = scene.add.graphics().setPosition(p.x, p.y).setDepth(DEPTH);
  const color = colors[kind];
  if (kind === 'tiger') {
    for (const x of [-7, 0, 7]) {
      g.fillStyle(0xf57129).fillTriangle(x - 10, 15, x + 3, -7, x + 10, -15);
      g.fillStyle(0xfff9e6).fillTriangle(x - 10, 15, x + 7, -13, x + 2, -8);
    }
  } else {
    const n = kind === 'ice' ? 6 : 8;
    for (let i = 0; i < n; i++) {
      const a = (i * Math.PI * 2) / n;
      const x = Math.cos(a),
        y = Math.sin(a);
      if (kind === 'lotus' || kind === 'fire') {
        g.fillStyle(color).fillCircle(x * 10, y * 10, 3);
        g.fillStyle(0xfffbb0).fillCircle(x * 10 - 1, y * 10 - 1, 1.5);
      } else {
        const length = kind === 'ice' || i % 2 ? 15 : 9;
        g.fillStyle(color).fillTriangle(
          4 * x - y * 2,
          4 * y + x * 2,
          4 * x + y * 2,
          4 * y - x * 2,
          length * x,
          length * y,
        );
        g.lineStyle(1, 0xffffff).lineBetween(4 * x, 4 * y, length * x, length * y);
      }
    }
  }
  g.setScale(0.35);
  scene.tweens.add({
    targets: g,
    scale: p.scale * power * 1.25,
    alpha: 0,
    ease: 'Quad.Out',
    duration: 260,
    onComplete: () => g.destroy(),
  });
}

function lightning(scene, start, end, power) {
  const g = scene.add.graphics().setDepth(DEPTH);
  const points = [start];
  const dx = end.x - start.x,
    dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  const count = Math.ceil(length / 10);
  for (let i = 1; i < count; i++) {
    const offset = ((i % 2 ? 1 : -1) * (2 + Math.random() * 4)) / length;
    points.push({ x: start.x + (dx * i) / count - dy * offset, y: start.y + (dy * i) / count + dx * offset });
  }
  points.push(end);
  g.lineStyle(10 * power, 0x732af7, 0.36).strokePoints(points);
  g.lineStyle(4 * power, colors.storm).strokePoints(points);
  g.lineStyle(1.6, 0xffeeff).strokePoints(points);
  scene.tweens.add({ targets: g, alpha: 0, duration: 210, onComplete: () => g.destroy() });
}

// Vệt đạn theo độ cao trên đảo. Các mắt xích sét bắt đầu ngay tại ma vừa trúng đòn.
export function drawShot(scene, e, drawX) {
  const { kind, level, empowered } = e;
  const color = colors[kind];
  const power = 1 + (level - 1) * 0.15 + (empowered ? 0.35 : 0);
  const x1 = e.chain ? drawX(e.x1) : e.x1,
    x2 = drawX(e.x2);
  const arc = arcs[kind] ?? 4;
  const point = (t) =>
    project(x1 + (x2 - x1) * t, e.y1 + (e.y2 - e.y1) * t, 16 + (e.chain ? 0 : (14 + 4 * arc * t) * (1 - t)));
  const start = point(0),
    end = point(1);
  if (scene.reducedMotion) {
    const g = scene.add.graphics().setDepth(DEPTH);
    g.lineStyle(2, color, 0.85).lineBetween(start.x, start.y, end.x, end.y);
    scene.tweens.add({ targets: g, alpha: 0, duration: 100, onComplete: () => g.destroy() });
    return;
  }
  if (kind === 'storm') {
    lightning(scene, start, end, power);
    burst(scene, kind, end, power);
    return;
  }
  const trail = scene.add.graphics().setDepth(DEPTH);
  const spark = scene.light(start.x, start.y, 25 * power, color).setDepth(DEPTH + 1);
  const arrow = kind === 'bow' || kind === 'crossbow';
  const heavy = kind === 'cannon' || kind === 'fire' || kind === 'drum';
  scene.tweens.addCounter({
    from: 0,
    to: 1,
    duration: arrow ? 110 : heavy ? 220 : 155,
    onUpdate: (tween) => {
      const t = tween.getValue();
      const tail = Math.max(0, t - 0.45);
      const path = Array.from({ length: 7 }, (_, i) => point(tail + ((t - tail) * i) / 6));
      const p = path.at(-1),
        prev = path.at(-2);
      const size = power * p.scale;
      trail
        .clear()
        .lineStyle(6 * size, color, 0.42)
        .strokePoints(path);
      trail.lineStyle(2.8 * size, color).strokePoints(path);
      trail.lineStyle(1.1 * size, 0xffffeb).strokePoints(path);
      spark.setPosition(p.x, p.y);
      if (kind === 'dragon' || kind === 'fox') {
        for (const side of [-1, 1]) {
          const twist = path.map(({ x, y }, i) => ({
            x: x + side * Math.cos(t * 10 + i) * 5,
            y: y + side * Math.sin(t * 10 + i) * 5,
          }));
          trail.lineStyle(1.6, kind === 'fox' ? 0xffd8fd : 0xffe074).strokePoints(twist);
        }
      }
      if (arrow || kind === 'fan') {
        const angle = Math.atan2(p.y - prev.y, p.x - prev.x);
        const x = Math.cos(angle) * size,
          y = Math.sin(angle) * size;
        if (arrow) {
          trail
            .fillStyle(0xffffcd)
            .fillTriangle(
              p.x + 5 * x,
              p.y + 5 * y,
              p.x - 5 * x - 3 * y,
              p.y - 5 * y + 3 * x,
              p.x - 5 * x + 3 * y,
              p.y - 5 * y - 3 * x,
            );
        } else {
          trail
            .lineStyle(3, 0xdfffff)
            .beginPath()
            .arc(p.x - 9 * x, p.y - 9 * y, 10 * size, angle - 1.3, angle + 1.3)
            .strokePath();
        }
      } else {
        trail.fillStyle(kind === 'cannon' ? 0x352035 : color).fillCircle(p.x, p.y, (heavy ? 6 : 4) * size);
        trail.fillStyle(0xffffe4).fillCircle(p.x - 1, p.y - 1, 2 * size);
      }
    },
    onComplete: () => {
      trail.destroy();
      spark.destroy();
      if (empowered || !arrow) burst(scene, kind, end, power);
    },
  });
}

export function drawStatus(g, enemy, p, time, still) {
  const { x, y, scale } = p;
  const radius = (enemy.radius + 4) * scale;
  if (enemy.freezeUntil > time) {
    for (const i of [-1, 1, 0]) {
      const u = x + i * radius * 0.72,
        top = y - radius * (i ? 1.25 : 1.75);
      g.fillStyle(0x63dcff, 0.62).fillTriangle(u - 6, y, u, top, u + 6, y);
      g.lineStyle(1.6, 0xebffff).lineBetween(u - 6, y, u, top);
    }
  }
  if (enemy.markUntil > time) {
    g.lineStyle(3, 0x912454).strokeEllipse(x, y, radius * 2.35, radius);
    g.lineStyle(1.6, 0xffa8e7).strokeEllipse(x, y, radius * 2.35, radius);
  }
  if (enemy.shredUntil > time && enemy.armor) {
    g.fillStyle(0xffba36).fillTriangle(x - 6, y - 4, x + 6, y - 4, x, y + 3);
    g.fillStyle(0x873b2b).fillTriangle(x - 4, y - 4, x + 4, y - 4, x, y);
  }
  // Chỉ vẽ một cụm hạt cho mỗi loại hiệu ứng, kể cả khi nhiều tháp cùng bắn.
  if (!enemy.dots.size) return;
  const types = new Set();
  for (const dot of enemy.dots.values()) types.add(dot.type);
  for (const type of types) {
    const side = type === 'lotus' ? -1 : 1;
    for (let i = 0; i < 3; i++) {
      const t = ((still ? 0 : time * 1.5) + i / 3) % 1;
      const u = x + side * (radius - 2 + Math.sin(t * 7) * 3),
        v = y - radius * 2 * t;
      g.fillStyle(colors[type], 1 - t * 0.6).fillCircle(u, v, 3);
      g.fillStyle(0xffffa7).fillCircle(u - 1, v - 1, 1.3);
    }
  }
}
