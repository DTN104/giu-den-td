import test from 'node:test';
import assert from 'node:assert/strict';
import { TOWERS, TOWER_ORDER, skillText } from './data.js';
import { createGame, placeTower, spawnEnemy, step, towerStats, upgradeCost, upgradeTower } from './sim.js';

function setup(type, level = 1) {
  const game = createGame();
  game.gold = 10000;
  game.phase = 'wave';
  const tower = placeTower(game, type, 5, 3);
  for (let i = 1; i < level; i++) assert.ok(upgradeTower(game, tower));
  function target(offset = 20, kind = 'wisp') {
    return Object.assign(spawnEnemy(game, kind), {
      x: tower.x + offset,
      y: tower.y,
      speed: 0,
      hp: 1000,
      maxHp: 1000,
    });
  }
  return { game, tower, target };
}

function near(value, expected) {
  assert.ok(Math.abs(value - expected) < 1e-6, `${value} != ${expected}`);
}

test('shop has all 14 towers once, with prices based on original construction cost', () => {
  assert.equal(TOWER_ORDER.length, 14);
  assert.deepEqual([...TOWER_ORDER].sort(), Object.keys(TOWERS).sort());
  for (const type of TOWER_ORDER) {
    const { game, tower } = setup(type);
    const base = TOWERS[type].cost;
    assert.equal(game.gold, 10000 - base);
    for (const factor of [1.5, 2.5]) {
      const cost = base * factor;
      assert.equal(upgradeCost(tower), cost);
      game.gold = cost - 1;
      assert.equal(upgradeTower(game, tower), false);
      assert.equal(game.gold, cost - 1);
      game.gold++;
      assert.equal(upgradeTower(game, tower), true);
      assert.equal(game.gold, 0);
    }
    assert.equal(tower.spent, base * 5);
    assert.equal(upgradeCost(tower), null);
    assert.equal(new Set([1, 2, 3].map((level) => skillText(type, level))).size, 3);
  }
});

test('storm chains beyond tower range with falloff, no repeats and a maximum jump distance', () => {
  const { game, target } = setup('storm');
  const enemies = [40, 125, 210, 290].map((x) => target(x));
  step(game, 0.01);
  [11, 8.8, 7.04, 0].forEach((damage, i) => near(1000 - enemies[i].hp, damage));
  assert.deepEqual(
    game.events.map((e) => e.chain),
    [false, true, true],
  );
  const isolated = setup('storm', 3);
  isolated.target(10);
  const far = isolated.target(106);
  step(isolated.game, 0.01);
  assert.equal(far.hp, 1000);
});

test('fan fires independently at up to 3/4/7 distinct enemies in range', () => {
  for (const level of [1, 2, 3]) {
    const { game, target } = setup('fan', level);
    const outside = target(151);
    const enemies = [10, 30, 50, 70, 90, 110, 125, 130].map((x) => target(x));
    step(game, 0.01);
    assert.equal(outside.hp, 1000);
    assert.equal(enemies.filter((e) => e.hp < 1000).length, [3, 4, 7][level - 1]);
    assert.ok(game.events.every((e) => !e.chain));
  }
});

test('poison refreshes by source, stacks with area burn and stops at its duration', () => {
  const { game, target, tower } = setup('lotus');
  const first = target(),
    second = target(60),
    outside = target(76);
  step(game, 0.01);
  tower.cooldown = 0;
  placeTower(game, 'fire', 5, 4);
  step(game, 0.5);
  assert.equal(first.dots.size, 2);
  assert.equal(second.dots.size, 1);
  game.towers = [];
  step(game, 3.5);
  near(first.hp, 1000 - 5 * 2 - 11 - 6 * 3.5 - 3 * 2);
  near(second.hp, 1000 - 11 - 3 * 2);
  assert.equal(first.dots.size, 0);
  assert.equal(outside.hp, 1000);
});

test('ice stops movement briefly, cannot chain-lock, and lasts less on bosses', () => {
  for (const type of ['wisp', 'boss']) {
    const { game, tower, target } = setup('ice', 3);
    const e = target(20, type);
    step(game, 0.01);
    const duration = type === 'boss' ? 1.15 * 0.35 : 1.15;
    near(e.freezeUntil - game.time, duration);
    e.speed = 40;
    step(game, duration - 0.01);
    assert.equal(e.progress, 0);
    tower.cooldown = 0;
    step(game, 0.02);
    assert.ok(e.progress > 0 && e.freezeUntil < game.time);
    step(game, 1.51);
    assert.ok(e.freezeUntil > game.time);
  }
});

test('crossbow ramps up to four bonuses then resets on a different target', () => {
  const { game, target } = setup('crossbow');
  const e = target();
  for (const damage of [5, 5.75, 6.5, 7.25, 8, 8]) {
    const before = e.hp;
    step(game, 0.41);
    near(before - e.hp, damage);
  }
  const next = target(50);
  next.progress = 1;
  step(game, 0.41);
  near(next.hp, 995);
});

test('cannon shreds armour and fox increases subsequent hits, both expire', () => {
  const { game, target } = setup('cannon');
  const e = target(20, 'armored');
  placeTower(game, 'fox', 5, 4);
  const lantern = placeTower(game, 'lantern', 6, 3);
  step(game, 0.01);
  near(1000 - e.hp, 26 - 3 + (10 - 3 + 8 - 3) * 1.2);
  game.towers = [lantern];
  const before = e.hp;
  step(game, 3.1);
  near(before - e.hp, 5);
  step(game, 1);
  near(before - e.hp, 5 + 3);
});

test('tiger executes weakened enemies while bosses take a double hit', () => {
  const { game, target } = setup('tiger');
  const normal = target(20, 'armored'),
    boss = target(30, 'boss');
  normal.hp = boss.hp = 120;
  step(game, 0.01);
  assert.equal(normal.dead, true);
  step(game, 1.01);
  near(boss.hp, 120 - (36 - 2));
  assert.equal(game.kills, 1);
});

test('dragon scales off remaining HP, capped at triple damage including base', () => {
  const { game, target } = setup('dragon');
  const e = target(20, 'boss');
  step(game, 0.01);
  near(e.hp, 950);
  step(game, 1.34);
  near(e.hp, 950 - 20 - 950 * 0.03);
  e.maxHp = e.hp = 10000;
  step(game, 1.34);
  near(e.hp, 9940);
});

test('upgrades improve lantern burst, drum radius, bell slow and bow vs armour', () => {
  const lantern = setup('lantern', 2);
  const e = lantern.target();
  for (let i = 0; i < 3; i++) step(lantern.game, 0.81);
  near(1000 - e.hp, 8 * 1.6 * 4);
  const drum = setup('drum', 3);
  drum.target(10);
  const inside = drum.target(106),
    outside = drum.target(107);
  step(drum.game, 0.01);
  near(inside.hp, 972);
  near(outside.hp, 1000);
  const bell = setup('bell', 3);
  const slowed = bell.target();
  step(bell.game, 0.01);
  near(slowed.slowFactor, 0.25);
  const bow = setup('bow', 2);
  const armored = bow.target(20, 'armored');
  step(bow.game, 0.01);
  near(1000 - armored.hp, 40 * 1.6 * 1.6);
});

test('level 3 gives every tower 2.1 times level 2 base DPS, including its actual attack interval', () => {
  for (const type of TOWER_ORDER) {
    const { game, tower, target } = setup(type, 3);
    const previous = towerStats({ type, level: 2 });
    const current = towerStats(tower);
    near(current.damage * current.rate, previous.damage * previous.rate * 2.1);
    near(current.range, TOWERS[type].range * 1.2);
    target();
    step(game, 0.01);
    near(tower.cooldown, 1 / (previous.rate * 1.2));
  }
});

test('level 3 storm retains full damage through all five jumps', () => {
  const { game, target } = setup('storm', 3);
  const enemies = [20, 90, 160, 230, 300, 370].map((x) => target(x));
  step(game, 0.01);
  for (const e of enemies.slice(0, 5)) near(e.hp, 1000 - 11 * 2.8);
  assert.equal(enemies[5].hp, 1000);
});

test('twin shots respect target priority and apply their effect once to each distinct target', () => {
  const affected = {
    ice: (e) => e.freezeUntil > 0,
    lotus: (e) => e.dots.size === 1,
    cannon: (e) => e.shredUntil > 0,
    fox: (e) => e.markUntil > 0,
  };
  for (const [type, check] of Object.entries(affected)) {
    for (const level of [2, 3]) {
      const { game, tower, target } = setup(type, level);
      tower.mode = 'closest';
      const enemies = [200, 90, 60, 30].map((x) => target(x));
      step(game, 0.01);
      assert.deepEqual(enemies.map(check), [false, false, level === 3, true]);
      assert.equal(game.events.filter((e) => e.type === 'shot').length, level - 1);
      game.enemies = [enemies[3]];
      game.events.length = 0;
      tower.cooldown = 0;
      step(game, 0.01);
      assert.equal(game.events.length, 1);
    }
  }
});

test('level 3 dragon caps its bonus at triple base damage and fire burns within 80px', () => {
  const dragon = setup('dragon', 3);
  const boss = dragon.target(20, 'boss');
  boss.maxHp = boss.hp = 10000;
  step(dragon.game, 0.01);
  near(10000 - boss.hp, 20 * 2.8 * 4);
  const fire = setup('fire', 3);
  fire.target(10);
  const inside = fire.target(90), outside = fire.target(91);
  step(fire.game, 0.01);
  assert.equal(inside.dots.size, 1);
  assert.equal(outside.hp, 1000);
});
