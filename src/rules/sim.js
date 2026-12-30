// Mô phỏng tower defense thuần JS: không Phaser, chạy được dưới `node --test`.
import {
  TILE, COLS, ROWS, WAYPOINTS, START_GOLD, START_LIVES, SELL_REFUND, BUILD_SECONDS,
  HP_GROWTH, BOUNTY_GROWTH, LEVELS, TOWERS, ENEMIES, TARGET_MODES, WAVES, clearBonus,
} from './data.js';

export const PATH = WAYPOINTS.map(([c, r]) => ({ x: (c + 0.5) * TILE, y: (r + 0.5) * TILE }));

export const PATH_LENGTH = PATH.slice(1).reduce(
  (sum, p, i) => sum + Math.hypot(p.x - PATH[i].x, p.y - PATH[i].y), 0);

// Các ô nằm trên đường đi: không được xây lên.
export const PATH_CELLS = (() => {
  const cells = new Set();
  for (let i = 1; i < WAYPOINTS.length; i++) {
    let [c, r] = WAYPOINTS[i - 1];
    const [c2, r2] = WAYPOINTS[i];
    const dc = Math.sign(c2 - c);
    const dr = Math.sign(r2 - r);
    for (;;) {
      if (c >= 0 && c < COLS && r >= 0 && r < ROWS) cells.add(`${c},${r}`);
      if (c === c2 && r === r2) break;
      c += dc;
      r += dr;
    }
  }
  return cells;
})();

export function cellCenter(c, r) {
  return { x: (c + 0.5) * TILE, y: (r + 0.5) * TILE };
}

export function createGame() {
  return {
    gold: START_GOLD,
    lives: START_LIVES,
    waveIndex: 0, // đợt sắp tới (build) hoặc đang đánh (wave)
    phase: 'build', // build | wave | won | lost
    countdown: 0,
    time: 0,
    waveTime: 0,
    towers: [],
    enemies: [],
    spawnQueue: [],
    events: [],
    nextId: 1,
    kills: 0,
    leaks: 0,
  };
}

// ---------- Kinh tế và tháp ----------

export function canPlace(game, c, r) {
  if (!Number.isInteger(c) || !Number.isInteger(r)) return false;
  if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return false;
  if (PATH_CELLS.has(`${c},${r}`)) return false;
  return !game.towers.some((t) => t.c === c && t.r === r);
}

export function placeTower(game, type, c, r) {
  const def = TOWERS[type];
  if (!def || game.phase === 'won' || game.phase === 'lost') return null;
  if (!canPlace(game, c, r) || game.gold < def.cost) return null;
  game.gold -= def.cost;
  const tower = {
    id: game.nextId++, type, c, r, ...cellCenter(c, r),
    level: 1, spent: def.cost, cooldown: 0, mode: 'first',
  };
  game.towers.push(tower);
  return tower;
}

export function towerStats(tower) {
  const def = TOWERS[tower.type];
  const lv = LEVELS[tower.level - 1];
  return { damage: def.damage * lv.damage, range: def.range * lv.range, rate: def.rate };
}

export function upgradeCost(tower) {
  const next = LEVELS[tower.level];
  return next ? Math.round(TOWERS[tower.type].cost * next.cost) : null;
}

export function upgradeTower(game, tower) {
  const cost = upgradeCost(tower);
  if (cost === null || game.gold < cost || !game.towers.includes(tower)) return false;
  game.gold -= cost;
  tower.spent += cost;
  tower.level += 1;
  return true;
}

export function sellValue(tower) {
  return Math.floor(tower.spent * SELL_REFUND);
}

export function sellTower(game, tower) {
  const index = game.towers.indexOf(tower);
  if (index < 0) return false;
  game.towers.splice(index, 1);
  game.gold += sellValue(tower);
  return true;
}

export function cycleTargeting(tower) {
  tower.mode = TARGET_MODES[(TARGET_MODES.indexOf(tower.mode) + 1) % TARGET_MODES.length];
  return tower.mode;
}

// ---------- Đợt ma ----------

export function enemyHp(type, waveIndex) {
  return Math.round(ENEMIES[type].hp * HP_GROWTH ** waveIndex);
}

export function waveSummary(waveIndex) {
  const wave = WAVES[waveIndex];
  if (!wave) return [];
  return wave.groups.map((g) => ({ type: g.type, count: g.count, name: ENEMIES[g.type].name }));
}

export function earlyBonus(game) {
  return game.phase === 'build' && game.waveIndex > 0 ? Math.ceil(Math.max(0, game.countdown)) : 0;
}

// Gọi đợt kế tiếp. Gọi sớm được thưởng 1 vàng cho mỗi giây bỏ qua.
export function callWave(game) {
  if (game.phase !== 'build' || game.waveIndex >= WAVES.length) return false;
  game.gold += earlyBonus(game);
  let at = 0;
  game.spawnQueue = [];
  for (const group of WAVES[game.waveIndex].groups) {
    for (let i = 0; i < group.count; i++) {
      game.spawnQueue.push({ at, type: group.type });
      at += group.spacing;
    }
    at += 1;
  }
  game.phase = 'wave';
  game.waveTime = 0;
  game.countdown = 0;
  return true;
}

export function spawnEnemy(game, type) {
  const def = ENEMIES[type];
  const hp = enemyHp(type, game.waveIndex);
  const enemy = {
    id: game.nextId++, type, x: PATH[0].x, y: PATH[0].y, wp: 1, progress: 0,
    hp, maxHp: hp, speed: def.speed, armor: def.armor, radius: def.radius, leak: def.leak,
    bounty: Math.round(def.bounty * BOUNTY_GROWTH ** game.waveIndex),
    slowUntil: 0, slowFactor: 1, dead: false,
  };
  game.enemies.push(enemy);
  return enemy;
}

// Đi hết quãng đường của bước này, mang phần dư qua góc cua:
// ma nhanh không mất thời gian ở góc và không vọt quá đà.
export function advanceEnemy(game, enemy, dt) {
  const slowed = game.time < enemy.slowUntil;
  let remaining = enemy.speed * (slowed ? enemy.slowFactor : 1) * dt;
  while (remaining > 0) {
    const target = PATH[enemy.wp];
    const dx = target.x - enemy.x;
    const dy = target.y - enemy.y;
    const toGo = Math.hypot(dx, dy);
    if (toGo > remaining) {
      enemy.x += (dx / toGo) * remaining;
      enemy.y += (dy / toGo) * remaining;
      enemy.progress += remaining;
      return;
    }
    enemy.x = target.x;
    enemy.y = target.y;
    enemy.progress += toGo;
    remaining -= toGo;
    enemy.wp += 1;
    if (enemy.wp >= PATH.length) {
      // Lọt vào đền: mất mạng và không có tiền thưởng.
      enemy.dead = true;
      game.lives = Math.max(0, game.lives - enemy.leak);
      game.leaks += 1;
      game.events.push({ type: 'leak', x: enemy.x, y: enemy.y });
      return;
    }
  }
}

export function acquireTarget(tower, enemies, mode = tower.mode, range = towerStats(tower).range) {
  let best = null;
  let bestKey = -Infinity;
  for (const e of enemies) {
    if (e.dead) continue;
    const dist = Math.hypot(e.x - tower.x, e.y - tower.y);
    if (dist > range) continue;
    const key = mode === 'closest' ? -dist : mode === 'strongest' ? e.hp : e.progress;
    if (key > bestKey) {
      best = e;
      bestKey = key;
    }
  }
  return best;
}

function hit(game, enemy, amount, pierce) {
  if (enemy.dead) return;
  enemy.hp -= pierce ? amount : Math.max(1, amount - enemy.armor);
  if (enemy.hp <= 0) {
    enemy.dead = true;
    game.gold += enemy.bounty;
    game.kills += 1;
    game.events.push({ type: 'die', x: enemy.x, y: enemy.y, enemy: enemy.type, bounty: enemy.bounty });
  }
}

function fireTowers(game, dt) {
  for (const tower of game.towers) {
    tower.cooldown = Math.max(0, tower.cooldown - dt);
    if (tower.cooldown > 0) continue;
    const def = TOWERS[tower.type];
    const stats = towerStats(tower);

    if (def.pulse) {
      const inRange = game.enemies.filter(
        (e) => !e.dead && Math.hypot(e.x - tower.x, e.y - tower.y) <= stats.range);
      if (inRange.length === 0) continue;
      for (const e of inRange) {
        e.slowUntil = game.time + def.slowFor;
        e.slowFactor = def.slow;
        hit(game, e, stats.damage, false);
      }
      game.events.push({ type: 'pulse', x: tower.x, y: tower.y, range: stats.range });
    } else {
      const target = acquireTarget(tower, game.enemies, tower.mode, stats.range);
      if (!target) continue;
      const { x, y } = target;
      game.events.push({ type: 'shot', kind: tower.type, x1: tower.x, y1: tower.y, x2: x, y2: y });
      if (def.splash) {
        for (const e of game.enemies) {
          if (Math.hypot(e.x - x, e.y - y) <= def.splash) hit(game, e, stats.damage, false);
        }
        game.events.push({ type: 'splash', x, y, radius: def.splash });
      } else {
        hit(game, target, stats.damage, !!def.pulse || !!def.pierce);
      }
    }
    tower.cooldown = 1 / stats.rate;
  }
}

// Tiến mô phỏng dt giây theo đồng hồ game (tua nhanh = nhân đồng hồ, không phải số khung hình).
export function step(game, dt) {
  if (game.phase === 'won' || game.phase === 'lost') return;
  game.time += dt;

  if (game.phase === 'build') {
    if (game.waveIndex > 0) {
      game.countdown -= dt;
      if (game.countdown <= 0) callWave(game);
    }
    return;
  }

  game.waveTime += dt;
  while (game.spawnQueue.length && game.spawnQueue[0].at <= game.waveTime) {
    spawnEnemy(game, game.spawnQueue.shift().type);
  }

  for (const enemy of game.enemies) advanceEnemy(game, enemy, dt);
  fireTowers(game, dt);
  game.enemies = game.enemies.filter((e) => !e.dead);

  if (game.lives <= 0) {
    game.phase = 'lost';
    return;
  }
  if (game.spawnQueue.length === 0 && game.enemies.length === 0) {
    game.gold += clearBonus(game.waveIndex);
    game.waveIndex += 1;
    if (game.waveIndex >= WAVES.length) {
      game.phase = 'won';
    } else {
      game.phase = 'build';
      game.countdown = BUILD_SECONDS;
    }
  }
}
