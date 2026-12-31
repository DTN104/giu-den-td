// Mô phỏng tower defense thuần JS: không Phaser, chạy được dưới `node --test`.
import {
  TILE, COLS, ROWS, WAYPOINTS, START_GOLD, START_LIVES, SELL_REFUND, BUILD_SECONDS,
  HP_GROWTH, BOUNTY_GROWTH, ARMOR_GROWTH, LEVELS, TOWERS, ENEMIES, TARGET_MODES, WAVES, clearBonus, hasTwinShot,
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
    combatTicks: 0,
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
  return { damage: def.damage * lv.damage, range: def.range * lv.range, rate: def.rate * lv.rate };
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
  return Math.round(ENEMIES[type].hp * HP_GROWTH ** waveIndex * (WAVES[waveIndex]?.hpScale ?? 1));
}

export function enemyArmor(type, waveIndex) {
  return Math.round(ENEMIES[type].armor * ARMOR_GROWTH ** waveIndex);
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
    hp, maxHp: hp, speed: def.speed, armor: enemyArmor(type, game.waveIndex), radius: def.radius, leak: def.leak,
    bounty: Math.round(def.bounty * BOUNTY_GROWTH ** game.waveIndex),
    slowUntil: 0, slowFactor: 1, dead: false,
    freezeUntil: 0, thawUntil: 0, markUntil: 0, shredUntil: 0, dots: new Map(),
  };
  game.enemies.push(enemy);
  return enemy;
}

// Đi hết quãng đường của bước này, mang phần dư qua góc cua:
// ma nhanh không mất thời gian ở góc và không vọt quá đà.
export function advanceEnemy(game, enemy, dt) {
  if (game.time < enemy.freezeUntil) return;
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

function hit(game, enemy, amount, pierce = false) {
  if (enemy.dead) return;
  const armor = Math.max(0, enemy.armor - (enemy.shredUntil > game.time ? enemy.shred : 0));
  const damage = pierce ? amount : Math.max(1, amount - armor);
  enemy.hp -= damage * (enemy.markUntil > game.time ? 1 + enemy.mark / 100 : 1);
  if (enemy.hp <= 0) {
    enemy.dead = true;
    game.gold += enemy.bounty;
    game.kills += 1;
    game.events.push({ type: 'die', x: enemy.x, y: enemy.y, enemy: enemy.type, bounty: enemy.bounty });
  }
}

// Mỗi tháp duy trì một hiệu ứng trên mỗi ma. Bắn lại chỉ làm mới thời hạn.
function applyDot(enemy, tower, dps, duration) {
  enemy.dots.set(tower.id, { type: tower.type, dps, remaining: duration });
}

function tickDots(game, enemy, dt) {
  for (const [id, dot] of enemy.dots) {
    hit(game, enemy, dot.dps * Math.min(dt, dot.remaining), true);
    dot.remaining -= dt;
    if (dot.remaining <= 0) enemy.dots.delete(id);
    if (enemy.dead) return;
  }
}

function shot(game, tower, from, target, empowered = false) {
  game.events.push({
    type: 'shot',
    kind: tower.type,
    level: tower.level,
    empowered,
    chain: from !== tower,
    x1: from.x,
    y1: from.y,
    x2: target.x,
    y2: target.y,
  });
}

function attackGroup(game, tower, first, stats, count) {
  const chain = tower.type === 'storm';
  const struck = new Set();
  let target = first;
  let from = tower;
  while (target) {
    struck.add(target);
    shot(game, tower, from, target);
    hit(game, target, stats.damage * (chain ? TOWERS.storm.retention[tower.level - 1] ** (struck.size - 1) : 1));
    if (struck.size === count) break;
    if (chain) from = target;
    const candidates = game.enemies.filter((e) => !struck.has(e));
    target = chain
      ? acquireTarget(from, candidates, 'closest', TOWERS.storm.jump)
      : acquireTarget(tower, candidates, tower.mode, stats.range);
  }
}

function attack(game, tower, target, stats) {
  // Hai tia dùng cùng chế độ chọn mục tiêu, không dồn cả hai vào một ma.
  if (!hasTwinShot(tower.type, tower.level)) return strike(game, tower, target, stats);
  const remaining = game.enemies.filter((e) => e !== target);
  const second = acquireTarget(tower, remaining, tower.mode, stats.range);
  strike(game, tower, target, stats);
  if (second) strike(game, tower, second, stats);
}

function strike(game, tower, target, stats) {
  const def = TOWERS[tower.type];
  const skill = def.skill[tower.level - 1];
  let damage = stats.damage;
  switch (tower.type) {
    case 'bell':
      for (const e of game.enemies) {
        if (e.dead || Math.hypot(e.x - tower.x, e.y - tower.y) > stats.range) continue;
        const factor = 1 - skill / 100;
        if (e.slowUntil <= game.time || e.slowFactor >= factor) {
          e.slowUntil = game.time + def.slowFor;
          e.slowFactor = factor;
        }
        hit(game, e, damage);
      }
      game.events.push({ type: 'pulse', x: tower.x, y: tower.y, range: stats.range, level: tower.level });
      return;
    case 'storm':
    case 'fan':
      return attackGroup(game, tower, target, stats, skill);
    case 'drum':
    case 'fire': {
      const radius = def.splash?.[tower.level - 1] ?? skill;
      shot(game, tower, tower, target);
      for (const e of game.enemies) {
        if (e.dead || Math.hypot(e.x - target.x, e.y - target.y) > radius) continue;
        hit(game, e, damage);
        if (tower.type === 'fire') applyDot(e, tower, skill, def.duration);
      }
      game.events.push({ type: 'splash', kind: tower.type, x: target.x, y: target.y, radius });
      return;
    }
    case 'lantern':
      tower.shots = ((tower.shots ?? 0) + 1) % 3;
      if (!tower.shots) damage *= skill;
      break;
    case 'bow':
      if (target.armor) damage *= 1 + skill / 100;
      break;
    case 'lotus':
      applyDot(target, tower, skill, def.duration);
      break;
    case 'ice':
      // Tránh khóa vĩnh viễn khi nhiều tháp băng cùng đánh.
      if (target.thawUntil <= game.time) {
        target.freezeUntil = game.time + skill * (target.type === 'boss' ? 0.35 : 1);
        target.thawUntil = target.freezeUntil + 1.5;
      }
      break;
    case 'crossbow':
      tower.streak = tower.focus === target.id ? Math.min(4, tower.streak + 1) : 0;
      tower.focus = target.id;
      damage *= 1 + (tower.streak * skill) / 100;
      break;
    case 'cannon':
      if (target.shredUntil <= game.time || target.shred <= skill) {
        target.shred = skill;
        target.shredUntil = game.time + def.duration;
      }
      break;
    case 'tiger':
      if (target.hp <= (target.maxHp * skill) / 100) {
        damage = target.type === 'boss' ? damage * 2 : target.hp + target.armor;
      }
      break;
    case 'fox':
      if (target.markUntil <= game.time || target.mark <= skill) {
        target.mark = skill;
        target.markUntil = game.time + def.duration;
      }
      break;
    case 'dragon':
      damage += Math.min(damage * def.bonusCap[tower.level - 1], (target.hp * skill) / 100);
      break;
  }
  shot(game, tower, tower, target, damage > stats.damage);
  hit(game, target, damage, def.pierce);
}

function fireTowers(game, dt) {
  for (const tower of game.towers) {
    tower.cooldown = Math.max(0, tower.cooldown - dt);
    if (tower.cooldown > 0) continue;
    const stats = towerStats(tower);
    const target = acquireTarget(tower, game.enemies, tower.mode, stats.range);
    if (!target) continue;
    attack(game, tower, target, stats);
    tower.cooldown = 1 / stats.rate;
  }
}

// Dùng cùng nhịp chiến đấu với bot để tốc độ khung hình không làm thay đổi số phát bắn.
const TICKS_PER_SECOND = 60;

export function advanceFrame(game, seconds, speed) {
  if (game.phase !== 'wave') {
    step(game, seconds);
    return;
  }
  game.combatTicks += seconds * speed * TICKS_PER_SECOND;
  const ticks = Math.floor(game.combatTicks + 1e-9);
  game.combatTicks -= ticks;
  for (let i = 0; i < ticks; i++) {
    step(game, 1 / TICKS_PER_SECOND);
    if (game.phase !== 'wave') {
      game.combatTicks = 0;
      break;
    }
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

  for (const enemy of game.enemies) {
    if (enemy.dots.size) tickDots(game, enemy, dt);
    if (!enemy.dead) advanceEnemy(game, enemy, dt);
  }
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
