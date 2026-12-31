import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, enemyArmor, enemyHp, advanceFrame, PATH, PATH_LENGTH, PATH_CELLS, canPlace, placeTower, upgradeTower, upgradeCost,
  sellTower, sellValue, cycleTargeting, callWave, spawnEnemy, advanceEnemy, acquireTarget,
  step, towerStats, earlyBonus, cellCenter,
} from './sim.js';
import { START_GOLD, START_LIVES, TOWERS, ENEMIES, WAVES, HP_GROWTH, BUILD_SECONDS, clearBonus } from './data.js';

const DT = 1 / 60;

test('fast enemy keeps travel time within one tick of path_length / speed', () => {
  for (const mult of [1, 10]) {
    const game = createGame();
    const enemy = spawnEnemy(game, 'runner');
    enemy.speed = ENEMIES.runner.speed * mult;
    let t = 0;
    while (!enemy.dead && t < 1000) {
      advanceEnemy(game, enemy, DT);
      t += DT;
    }
    const expected = PATH_LENGTH / enemy.speed;
    assert.ok(Math.abs(t - expected) <= DT + 1e-9, `x${mult}: took ${t}, expected ${expected}`);
    assert.ok(Math.abs(enemy.progress - PATH_LENGTH) < 1e-6);
  }
});

test('"first" targets the most path progress even when another enemy is closer', () => {
  const game = createGame();
  const tower = placeTower(game, 'lantern', 5, 2);
  const lead = spawnEnemy(game, 'wisp');
  const near = spawnEnemy(game, 'wisp');
  // near: sát tháp nhưng đi sau; lead: xa hơn nhưng đã đi được nhiều hơn.
  Object.assign(near, { x: tower.x - 30, y: tower.y - 30, progress: 200 });
  Object.assign(lead, { x: tower.x - 40, y: tower.y + 100, progress: 400 });
  assert.equal(acquireTarget(tower, game.enemies, 'first'), lead);
  assert.equal(acquireTarget(tower, game.enemies, 'closest'), near);
  near.hp = 5;
  assert.equal(acquireTarget(tower, game.enemies, 'strongest'), lead);
  lead.x = tower.x + 1000; // ngoài tầm
  assert.equal(acquireTarget(tower, game.enemies, 'first'), near);
});

test('placement: not on the path, not stacked, not without gold', () => {
  const game = createGame();
  const [pc, pr] = [...PATH_CELLS][3].split(',').map(Number);
  assert.equal(canPlace(game, pc, pr), false);
  assert.equal(placeTower(game, 'lantern', pc, pr), null);
  assert.equal(canPlace(game, -1, 0), false);
  assert.equal(canPlace(game, 0, 99), false);
  assert.ok(placeTower(game, 'lantern', 5, 2));
  assert.equal(game.gold, START_GOLD - TOWERS.lantern.cost);
  assert.equal(placeTower(game, 'lantern', 5, 2), null);
  game.gold = 10;
  assert.equal(placeTower(game, 'lantern', 6, 3), null);
  assert.equal(game.gold, 10);
  assert.equal(game.towers.length, 1);
});

test('upgrade costs gold, caps at level 3; sell refunds 70% of spend once', () => {
  const game = createGame();
  game.gold = 1000;
  const tower = placeTower(game, 'lantern', 5, 2);
  const base = towerStats(tower).damage;
  assert.equal(upgradeCost(tower), 75);
  assert.equal(upgradeTower(game, tower), true);
  assert.equal(upgradeCost(tower), 125);
  assert.equal(upgradeTower(game, tower), true);
  assert.equal(upgradeTower(game, tower), false);
  assert.equal(tower.level, 3);
  assert.ok(towerStats(tower).damage > base * 2);
  assert.equal(tower.spent, 50 + 75 + 125);
  const before = game.gold;
  assert.equal(sellValue(tower), 175);
  assert.equal(sellTower(game, tower), true);
  assert.equal(sellTower(game, tower), false);
  assert.equal(game.gold, before + 175);
  assert.equal(canPlace(game, 5, 2), true);
});

test('targeting mode cycles', () => {
  const game = createGame();
  const tower = placeTower(game, 'lantern', 5, 2);
  assert.deepEqual([cycleTargeting(tower), cycleTargeting(tower), cycleTargeting(tower)],
    ['strongest', 'closest', 'first']);
});

test('a leak costs lives and pays no bounty', () => {
  const game = createGame();
  callWave(game);
  step(game, DT);
  assert.equal(game.enemies.length, 1);
  const gold = game.gold;
  advanceEnemy(game, game.enemies[0], 1000);
  assert.equal(game.lives, START_LIVES - 1);
  assert.equal(game.gold, gold);
  assert.equal(game.leaks, 1);
});

test('undefended game is lost; state then freezes', () => {
  const game = createGame();
  for (let i = 0; i < 60 * 600 && game.phase !== 'lost'; i++) {
    if (game.phase === 'build') callWave(game);
    step(game, DT);
  }
  assert.equal(game.phase, 'lost');
  assert.equal(game.lives, 0);
  const time = game.time;
  step(game, 1);
  assert.equal(game.time, time);
  assert.equal(placeTower(game, 'lantern', 5, 2), null);
});

test('armour blunts weak hits, bow pierces, bell slows', () => {
  const game = createGame();
  game.gold = 1000;
  game.phase = 'wave';
  const mk = () => {
    const e = spawnEnemy(game, 'armored');
    Object.assign(e, cellCenter(4, 3));
    e.wp = 2;
    return e;
  };
  const lantern = placeTower(game, 'lantern', 5, 3);
  let e = mk();
  step(game, DT);
  assert.equal(e.maxHp - e.hp, TOWERS.lantern.damage - ENEMIES.armored.armor);
  sellTower(game, lantern);
  game.enemies = [];

  placeTower(game, 'bow', 5, 3);
  e = mk();
  step(game, DT);
  assert.equal(e.maxHp - e.hp, TOWERS.bow.damage);
  game.towers = [];
  game.enemies = [];

  placeTower(game, 'bell', 5, 3);
  e = mk();
  step(game, DT);
  const y0 = e.y;
  step(game, 1);
  const moved = e.y - y0;
  assert.ok(Math.abs(moved - ENEMIES.armored.speed * 0.5) < 1, `moved ${moved}`);
});

test('clearing a wave pays the bonus, opens a build phase, and calling early pays seconds', () => {
  const game = createGame();
  game.gold = 0;
  assert.equal(earlyBonus(game), 0);
  callWave(game);
  assert.equal(callWave(game), false);
  step(game, DT);
  // Dọn sạch đợt bằng tay.
  game.spawnQueue = [];
  for (const e of game.enemies) e.dead = true;
  step(game, DT);
  assert.equal(game.phase, 'build');
  assert.equal(game.waveIndex, 1);
  assert.equal(game.gold, clearBonus(0));
  step(game, 2);
  assert.equal(earlyBonus(game), BUILD_SECONDS - 2);
  const gold = game.gold;
  assert.equal(callWave(game), true);
  assert.equal(game.gold, gold + BUILD_SECONDS - 2);
  assert.equal(game.phase, 'wave');
});

test('build countdown starts the next wave by itself; last wave cleared means won', () => {
  const game = createGame();
  game.waveIndex = WAVES.length - 1;
  game.countdown = 0.5;
  step(game, 1);
  assert.equal(game.phase, 'wave');
  game.spawnQueue = [];
  step(game, DT);
  assert.equal(game.phase, 'won');
});

test('path stays inside the map and reaches the last column', () => {
  assert.ok(PATH_CELLS.size > 30);
  assert.equal(PATH.at(-1).x, 19.5 * 48);
});

test('armour thickens with the wave, starting from the base value', () => {
  assert.equal(enemyArmor('armored', 0), ENEMIES.armored.armor);
  assert.equal(enemyArmor('wisp', WAVES.length - 1), 0);
  assert.ok(enemyArmor('armored', 12) > TOWERS.lantern.damage);
  const game = createGame();
  game.waveIndex = 12;
  assert.equal(spawnEnemy(game, 'armored').armor, enemyArmor('armored', 12));
});

test('only waves 6–12 have a midgame HP bonus and wave 10 pairs the boss with runners', () => {
  for (let i = 0; i < WAVES.length; i++) {
    const baseline = Math.round(ENEMIES.wisp.hp * HP_GROWTH ** i);
    if (i >= 5 && i < 12) assert.ok(enemyHp('wisp', i) > baseline);
    else assert.equal(enemyHp('wisp', i), baseline);
  }
  const game = createGame();
  game.waveIndex = 9;
  callWave(game);
  assert.equal(game.spawnQueue[0].type, 'boss');
  assert.equal(game.spawnQueue.filter(e => e.type === 'runner').length, 11);
  step(game, DT);
  assert.equal(game.enemies[0].hp, Math.round(ENEMIES.boss.hp * HP_GROWTH ** 9 * 1.4));
});

test('combat stays consistent across frame rates and fast-forward speeds', () => {
  function replay(fps, speed) {
    const game = createGame();
    placeTower(game, 'storm', 8, 4);
    callWave(game);
    for (let i = 0; i < 15 * fps / speed; i++) advanceFrame(game, 1 / fps, speed);
    assert.ok(game.kills > 0);
    return [game.kills, game.gold, game.waveTime, game.enemies.map(e => [e.hp, e.progress])];
  }
  const baseline = replay(60, 1);
  for (const fps of [30, 60, 90, 120, 144]) {
    for (const speed of [1, 2, 3]) assert.deepEqual(replay(fps, speed), baseline);
  }
});

test('fast-forward stops on wave clear and the next build timer uses real seconds', () => {
  const game = createGame();
  game.phase = 'wave';
  advanceFrame(game, 0.05, 3);
  assert.equal(game.phase, 'build');
  assert.equal(game.countdown, BUILD_SECONDS);
  for (let i = 0; i < 240; i++) advanceFrame(game, DT, 3);
  assert.ok(Math.abs(game.countdown - (BUILD_SECONDS - 4)) < 1e-8);
});
